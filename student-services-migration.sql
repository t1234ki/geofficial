-- GEOSOC member portal, event registration, reminders, and academic hub.
-- Run in Supabase SQL Editor after schema.sql.

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS phone TEXT;

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS event_time TIME,
  ADD COLUMN IF NOT EXISTS capacity INTEGER CHECK (capacity IS NULL OR capacity >= 0),
  ADD COLUMN IF NOT EXISTS reminder_hours_before INTEGER NOT NULL DEFAULT 24
    CHECK (reminder_hours_before BETWEEN 0 AND 168);

CREATE TABLE IF NOT EXISTS public.event_registrations (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID        NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT        NOT NULL,
  status      TEXT        NOT NULL CHECK (status IN ('confirmed', 'waitlisted', 'cancelled')),
  attended_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS event_registrations_event_status_idx
  ON public.event_registrations (event_id, status, created_at);

CREATE TABLE IF NOT EXISTS public.event_reminder_deliveries (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id   UUID        NOT NULL UNIQUE
                    REFERENCES public.event_registrations(id) ON DELETE CASCADE,
  due_at             TIMESTAMPTZ NOT NULL,
  status             TEXT        NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'cancelled')),
  attempts           INTEGER     NOT NULL DEFAULT 0,
  claimed_at         TIMESTAMPTZ,
  sent_at            TIMESTAMPTZ,
  next_attempt_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error         TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS event_reminder_due_idx
  ON public.event_reminder_deliveries (next_attempt_at, due_at)
  WHERE status IN ('pending', 'failed', 'sending');

CREATE TABLE IF NOT EXISTS public.academic_items (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  item_type     TEXT        NOT NULL
                CHECK (item_type IN ('course', 'timetable', 'research', 'office_hours')),
  title         TEXT        NOT NULL,
  description   TEXT,
  course_code   TEXT,
  level         INTEGER     CHECK (level IN (100, 200, 300, 400)),
  schedule_day  TEXT,
  starts_at     TIME,
  ends_at       TIME,
  location      TEXT,
  lecturer_name TEXT,
  link_url      TEXT,
  is_published  BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS academic_items_public_idx
  ON public.academic_items (item_type, level, schedule_day, starts_at)
  WHERE is_published;

ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_reminder_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read public events" ON public.events;
CREATE POLICY "Authenticated users read public events" ON public.events
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Members read own profile" ON public.members;
CREATE POLICY "Members read own profile" ON public.members
  FOR SELECT TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

DROP POLICY IF EXISTS "Members update own phone" ON public.members;
CREATE POLICY "Members update own phone" ON public.members
  FOR UPDATE TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  WITH CHECK (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

DROP POLICY IF EXISTS "Authenticated membership applications" ON public.members;
CREATE POLICY "Authenticated membership applications" ON public.members
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.prevent_member_self_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_admin_role(ARRAY['main_admin']) THEN
    NEW.status := 'pending';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_member_self_approval ON public.members;
CREATE TRIGGER prevent_member_self_approval
  BEFORE INSERT ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.prevent_member_self_approval();

CREATE OR REPLACE FUNCTION public.guard_member_self_service_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.has_admin_role(ARRAY['main_admin']) THEN
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.full_name IS DISTINCT FROM OLD.full_name
    OR NEW.student_id IS DISTINCT FROM OLD.student_id
    OR NEW.email IS DISTINCT FROM OLD.email
    OR NEW.level IS DISTINCT FROM OLD.level
    OR NEW.programme IS DISTINCT FROM OLD.programme
    OR NEW.status IS DISTINCT FROM OLD.status
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Members may update only their contact phone number.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_member_self_service_update ON public.members;
CREATE TRIGGER guard_member_self_service_update
  BEFORE UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.guard_member_self_service_update();

DROP POLICY IF EXISTS "Read own event registrations" ON public.event_registrations;
DROP POLICY IF EXISTS "Read event registrations as event admin" ON public.event_registrations;
CREATE POLICY "Read own event registrations" ON public.event_registrations
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Read event registrations as event admin" ON public.event_registrations
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin', 'read_only']));

DROP POLICY IF EXISTS "Public read published academic items" ON public.academic_items;
DROP POLICY IF EXISTS "Read academic items as authorised admin" ON public.academic_items;
DROP POLICY IF EXISTS "Manage academic items as authorised admin" ON public.academic_items;
CREATE POLICY "Public read published academic items" ON public.academic_items
  FOR SELECT TO anon, authenticated USING (is_published);
CREATE POLICY "Read academic items as authorised admin" ON public.academic_items
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin', 'portfolio_manager', 'read_only']));
CREATE POLICY "Manage academic items as authorised admin" ON public.academic_items
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin', 'portfolio_manager']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'content_admin', 'portfolio_manager']));

DROP POLICY IF EXISTS "Authenticated users read published announcements" ON public.announcements;
CREATE POLICY "Authenticated users read published announcements" ON public.announcements
  FOR SELECT TO authenticated
  USING (status = 'published' AND (published_at IS NULL OR published_at <= NOW()));

REVOKE ALL ON public.event_registrations, public.event_reminder_deliveries FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.event_registrations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_registrations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_reminder_deliveries TO service_role;
GRANT SELECT ON public.academic_items TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.academic_items TO authenticated;

-- Members may update only their phone; main admins retain status management.
REVOKE UPDATE ON public.members FROM authenticated;
GRANT UPDATE (phone, status) ON public.members TO authenticated;

CREATE OR REPLACE FUNCTION public.get_event_registration_summary(p_event_ids UUID[])
RETURNS TABLE (
  event_id UUID,
  capacity INTEGER,
  confirmed_count BIGINT,
  waitlist_count BIGINT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT e.id, e.capacity,
         count(r.id) FILTER (WHERE r.status = 'confirmed'),
         count(r.id) FILTER (WHERE r.status = 'waitlisted')
  FROM public.events e
  LEFT JOIN public.event_registrations r ON r.event_id = e.id
  WHERE e.id = ANY(p_event_ids)
  GROUP BY e.id, e.capacity;
$$;

CREATE OR REPLACE FUNCTION public.schedule_event_reminder(p_registration_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_due_at TIMESTAMPTZ;
BEGIN
  SELECT ((e.event_date + COALESCE(e.event_time, TIME '09:00')) AT TIME ZONE 'Africa/Accra')
           - make_interval(hours => e.reminder_hours_before)
    INTO v_due_at
  FROM public.event_registrations r
  JOIN public.events e ON e.id = r.event_id
  WHERE r.id = p_registration_id AND r.status = 'confirmed';

  IF v_due_at IS NULL THEN
    UPDATE public.event_reminder_deliveries
      SET status = 'cancelled'
      WHERE registration_id = p_registration_id AND status <> 'sent';
    RETURN;
  END IF;

  INSERT INTO public.event_reminder_deliveries AS current_delivery
    (registration_id, due_at, status, attempts, next_attempt_at, claimed_at, last_error)
  VALUES (p_registration_id, v_due_at, 'pending', 0, greatest(v_due_at, NOW()), NULL, NULL)
  ON CONFLICT (registration_id) DO UPDATE SET
    due_at = EXCLUDED.due_at,
    status = CASE
      WHEN current_delivery.status = 'sent' THEN 'sent'
      ELSE 'pending'
    END,
    attempts = CASE
      WHEN current_delivery.status = 'sent'
        THEN current_delivery.attempts
      ELSE 0
    END,
    next_attempt_at = greatest(EXCLUDED.due_at, NOW()),
    claimed_at = NULL,
    last_error = NULL
  WHERE current_delivery.status <> 'sent';
END;
$$;

CREATE OR REPLACE FUNCTION public.register_for_event(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT;
  v_event public.events%ROWTYPE;
  v_registration public.event_registrations%ROWTYPE;
  v_confirmed BIGINT;
  v_waitlisted BIGINT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in with a verified email before registering.'
      USING ERRCODE = '28000';
  END IF;
  SELECT lower(u.email) INTO v_email
  FROM auth.users u
  WHERE u.id = v_user_id AND u.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Verify your email address before registering.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_event
  FROM public.events e
  WHERE e.id = p_event_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.' USING ERRCODE = '22023';
  END IF;
  IF ((v_event.event_date + COALESCE(v_event.event_time, TIME '09:00'))
      AT TIME ZONE 'Africa/Accra') <= NOW() THEN
    RAISE EXCEPTION 'Registration is closed for this event.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_registration
  FROM public.event_registrations r
  WHERE r.event_id = p_event_id AND r.user_id = v_user_id;
  IF FOUND AND v_registration.status <> 'cancelled' THEN
    SELECT count(*) FILTER (WHERE r.status = 'confirmed'),
           count(*) FILTER (WHERE r.status = 'waitlisted')
      INTO v_confirmed, v_waitlisted
    FROM public.event_registrations r WHERE r.event_id = p_event_id;
    RETURN jsonb_build_object(
      'status', v_registration.status,
      'confirmed_count', v_confirmed,
      'waitlist_count', v_waitlisted,
      'capacity', v_event.capacity
    );
  END IF;

  SELECT count(*) INTO v_confirmed
  FROM public.event_registrations r
  WHERE r.event_id = p_event_id AND r.status = 'confirmed';

  INSERT INTO public.event_registrations (event_id, user_id, email, status)
  VALUES (
    p_event_id, v_user_id, v_email,
    CASE WHEN v_event.capacity IS NULL OR v_confirmed < v_event.capacity
      THEN 'confirmed' ELSE 'waitlisted' END
  )
  ON CONFLICT (event_id, user_id) DO UPDATE SET
    email = EXCLUDED.email,
    status = EXCLUDED.status,
    attended_at = NULL,
    updated_at = NOW()
  RETURNING * INTO v_registration;

  IF v_registration.status = 'confirmed' THEN
    PERFORM public.schedule_event_reminder(v_registration.id);
  END IF;

  SELECT count(*) FILTER (WHERE r.status = 'confirmed'),
         count(*) FILTER (WHERE r.status = 'waitlisted')
    INTO v_confirmed, v_waitlisted
  FROM public.event_registrations r WHERE r.event_id = p_event_id;
  RETURN jsonb_build_object(
    'status', v_registration.status,
    'confirmed_count', v_confirmed,
    'waitlist_count', v_waitlisted,
    'capacity', v_event.capacity
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_event_registration(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_registration public.event_registrations%ROWTYPE;
  v_promoted public.event_registrations%ROWTYPE;
  v_did_promote BOOLEAN := FALSE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in before changing an event registration.'
      USING ERRCODE = '28000';
  END IF;
  PERFORM 1 FROM public.events e WHERE e.id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_registration
  FROM public.event_registrations r
  WHERE r.event_id = p_event_id AND r.user_id = v_user_id
  FOR UPDATE;
  IF NOT FOUND OR v_registration.status = 'cancelled' THEN
    RETURN jsonb_build_object('status', 'cancelled');
  END IF;

  UPDATE public.event_registrations
    SET status = 'cancelled', updated_at = NOW()
    WHERE id = v_registration.id;
  PERFORM public.schedule_event_reminder(v_registration.id);

  IF v_registration.status = 'confirmed' THEN
    SELECT * INTO v_promoted
    FROM public.event_registrations r
    WHERE r.event_id = p_event_id AND r.status = 'waitlisted'
    ORDER BY r.created_at, r.id
    LIMIT 1
    FOR UPDATE;
    IF FOUND THEN
      UPDATE public.event_registrations
        SET status = 'confirmed', updated_at = NOW()
        WHERE id = v_promoted.id
        RETURNING * INTO v_promoted;
      PERFORM public.schedule_event_reminder(v_promoted.id);
      v_did_promote := TRUE;
    END IF;
  END IF;
  RETURN jsonb_build_object(
    'status', 'cancelled',
    'waitlisted_attendee_promoted', v_did_promote
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_event_attendance(
  p_registration_id UUID,
  p_attended BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_admin_role(ARRAY['main_admin', 'content_admin']) THEN
    RAISE EXCEPTION 'Only event administrators can update attendance.'
      USING ERRCODE = '42501';
  END IF;
  UPDATE public.event_registrations
    SET attended_at = CASE WHEN p_attended THEN NOW() ELSE NULL END,
        updated_at = NOW()
    WHERE id = p_registration_id AND status = 'confirmed';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Confirmed registration not found.' USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_event_reminder_jobs(p_limit INTEGER DEFAULT 100)
RETURNS TABLE (
  id UUID,
  email TEXT,
  event_title TEXT,
  event_date DATE,
  event_time TIME,
  location TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 500 THEN
    RAISE EXCEPTION 'Reminder batch size must be between 1 and 500.'
      USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  WITH due AS (
    SELECT d.id
    FROM public.event_reminder_deliveries d
    WHERE ((
      d.status IN ('pending', 'failed') AND d.next_attempt_at <= NOW()
    ) OR (
      d.status = 'sending' AND d.claimed_at < NOW() - INTERVAL '15 minutes'
    ))
      AND d.attempts < 5
    ORDER BY d.due_at, d.id
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  ),
  claimed AS (
    UPDATE public.event_reminder_deliveries d
      SET status = 'sending', attempts = d.attempts + 1, claimed_at = NOW()
      FROM due
      WHERE d.id = due.id
      RETURNING d.id, d.registration_id
  )
  SELECT claimed.id, r.email, e.title, e.event_date, e.event_time, e.location
  FROM claimed
  JOIN public.event_registrations r ON r.id = claimed.registration_id
  JOIN public.events e ON e.id = r.event_id
  WHERE r.status = 'confirmed';
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_event_capacity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.capacity IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.event_registrations r
    WHERE r.event_id = OLD.id AND r.status = 'confirmed'
    GROUP BY r.event_id HAVING count(*) > NEW.capacity
  ) THEN
    RAISE EXCEPTION 'Capacity cannot be lower than the number of confirmed registrations.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_event_capacity ON public.events;
CREATE TRIGGER guard_event_capacity
  BEFORE UPDATE OF capacity ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_capacity();

CREATE OR REPLACE FUNCTION public.reschedule_event_reminders()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.event_reminder_deliveries d
  SET due_at = ((NEW.event_date + COALESCE(NEW.event_time, TIME '09:00'))
                AT TIME ZONE 'Africa/Accra') - make_interval(hours => NEW.reminder_hours_before),
      next_attempt_at = greatest(
        ((NEW.event_date + COALESCE(NEW.event_time, TIME '09:00'))
          AT TIME ZONE 'Africa/Accra') - make_interval(hours => NEW.reminder_hours_before),
        NOW()
      )
  FROM public.event_registrations r
  WHERE r.id = d.registration_id
    AND r.event_id = NEW.id
    AND r.status = 'confirmed'
    AND d.status IN ('pending', 'failed');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reschedule_event_reminders ON public.events;
CREATE TRIGGER reschedule_event_reminders
  AFTER UPDATE OF event_date, event_time, reminder_hours_before ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.reschedule_event_reminders();

REVOKE ALL ON FUNCTION public.guard_member_self_service_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_member_self_approval() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.schedule_event_reminder(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_event_capacity() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reschedule_event_reminders() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_event_registration_summary(UUID[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.register_for_event(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancel_event_registration(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_event_attendance(UUID, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_event_reminder_jobs(INTEGER) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_event_registration_summary(UUID[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_for_event(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_event_registration(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_event_attendance(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_event_reminder_jobs(INTEGER) TO service_role;

-- Deploy with:
--   supabase functions deploy event-reminders --no-verify-jwt
-- Set CRON_SECRET, RESEND_API_KEY, and REMINDER_FROM_EMAIL as Edge Function
-- secrets. Configure Supabase Cron to POST /functions/v1/event-reminders every
-- five minutes with Authorization: Bearer <CRON_SECRET>. The function verifies
-- that secret itself; never place provider credentials in browser code.
