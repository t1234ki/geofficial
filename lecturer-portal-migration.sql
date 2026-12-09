-- Individual lecturer portal access and administrator-reviewed Academic Hub updates.
-- Apply after schema.sql, student-services-migration.sql, and lecturers-migration.sql.

ALTER TABLE public.academic_items
  DROP CONSTRAINT IF EXISTS academic_items_item_type_check;
ALTER TABLE public.academic_items
  ADD CONSTRAINT academic_items_item_type_check
  CHECK (item_type IN ('course', 'timetable', 'research', 'office_hours', 'resource'));

CREATE TABLE IF NOT EXISTS public.lecturer_portal_access (
  user_id     UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  lecturer_id UUID        NOT NULL UNIQUE REFERENCES public.lecturers(id) ON DELETE CASCADE,
  email       TEXT        NOT NULL,
  granted_by  UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lecturer_academic_submissions (
  item_id     UUID        PRIMARY KEY REFERENCES public.academic_items(id) ON DELETE CASCADE,
  user_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lecturer_id UUID        NOT NULL REFERENCES public.lecturers(id) ON DELETE CASCADE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_by UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.academic_items
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (approval_status IN ('draft', 'pending', 'approved', 'rejected'));

UPDATE public.academic_items
SET approval_status = CASE WHEN is_published THEN 'approved' ELSE 'draft' END
WHERE approval_status IS DISTINCT FROM
  CASE WHEN is_published THEN 'approved' ELSE 'draft' END;

CREATE INDEX IF NOT EXISTS academic_items_lecturer_updates_idx
  ON public.academic_items (updated_at DESC)
  WHERE is_published AND approval_status = 'approved';

ALTER TABLE public.lecturer_portal_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lecturer_academic_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecturers read own portal access" ON public.lecturer_portal_access;
DROP POLICY IF EXISTS "Main admins read lecturer portal access" ON public.lecturer_portal_access;
DROP POLICY IF EXISTS "Main admins revoke lecturer portal access" ON public.lecturer_portal_access;
CREATE POLICY "Lecturers read own portal access" ON public.lecturer_portal_access
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Main admins read lecturer portal access" ON public.lecturer_portal_access
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']));
CREATE POLICY "Main admins revoke lecturer portal access" ON public.lecturer_portal_access
  FOR DELETE TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']));

REVOKE ALL ON public.lecturer_portal_access FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.lecturer_portal_access TO authenticated;

DROP POLICY IF EXISTS "Lecturers read own academic submission metadata" ON public.lecturer_academic_submissions;
DROP POLICY IF EXISTS "Main admins read lecturer academic submission metadata" ON public.lecturer_academic_submissions;
CREATE POLICY "Lecturers read own academic submission metadata" ON public.lecturer_academic_submissions
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Main admins read lecturer academic submission metadata" ON public.lecturer_academic_submissions
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin', 'portfolio_manager', 'read_only']));
REVOKE ALL ON public.lecturer_academic_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lecturer_academic_submissions TO authenticated;

DROP POLICY IF EXISTS "Lecturers read own department profile" ON public.lecturers;
CREATE POLICY "Lecturers read own department profile" ON public.lecturers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lecturer_portal_access access
      WHERE access.user_id = auth.uid()
        AND access.lecturer_id = lecturers.id
    )
  );

DROP POLICY IF EXISTS "Public read published academic items" ON public.academic_items;
DROP POLICY IF EXISTS "Public read approved academic items" ON public.academic_items;
DROP POLICY IF EXISTS "Read academic items as authorised admin" ON public.academic_items;
DROP POLICY IF EXISTS "Manage academic items as authorised admin" ON public.academic_items;
DROP POLICY IF EXISTS "Lecturers read own academic submissions" ON public.academic_items;
DROP POLICY IF EXISTS "Lecturers submit academic updates" ON public.academic_items;
DROP POLICY IF EXISTS "Lecturers revise pending academic updates" ON public.academic_items;

CREATE POLICY "Public read approved academic items" ON public.academic_items
  FOR SELECT TO anon, authenticated
  USING (is_published AND approval_status = 'approved');
CREATE POLICY "Read academic items as authorised admin" ON public.academic_items
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY[
    'main_admin', 'content_admin', 'portfolio_manager', 'read_only'
  ]));
CREATE POLICY "Manage academic items as authorised admin" ON public.academic_items
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY[
    'main_admin', 'content_admin', 'portfolio_manager'
  ]))
  WITH CHECK (public.has_admin_role(ARRAY[
    'main_admin', 'content_admin', 'portfolio_manager'
  ]));
CREATE POLICY "Lecturers read own academic submissions" ON public.academic_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lecturer_academic_submissions submission
      WHERE submission.item_id = academic_items.id
        AND submission.user_id = auth.uid()
    )
  );
CREATE POLICY "Lecturers submit academic updates" ON public.academic_items
  FOR INSERT TO authenticated
  WITH CHECK (
    is_published = false
    AND approval_status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.lecturer_portal_access access
      WHERE access.user_id = auth.uid()
    )
  );
CREATE POLICY "Lecturers revise pending academic updates" ON public.academic_items
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lecturer_academic_submissions submission
      WHERE submission.item_id = academic_items.id
        AND submission.user_id = auth.uid()
    )
    AND approval_status IN ('pending', 'rejected')
    AND EXISTS (
      SELECT 1 FROM public.lecturer_portal_access access
      WHERE access.user_id = auth.uid()
    )
  )
  WITH CHECK (
    is_published = false
    AND approval_status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.lecturer_portal_access access
      WHERE access.user_id = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.guard_lecturer_academic_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_lecturer_name TEXT;
  v_lecturer_id UUID;
  v_is_admin BOOLEAN := public.has_admin_role(
    ARRAY['main_admin', 'content_admin', 'portfolio_manager']
  );
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF v_is_admin THEN
      NEW.approval_status := CASE WHEN NEW.is_published THEN 'approved' ELSE 'draft' END;
    ELSE
      SELECT lecturer.id, lecturer.full_name INTO v_lecturer_id, v_lecturer_name
      FROM public.lecturer_portal_access access
      JOIN public.lecturers lecturer ON lecturer.id = access.lecturer_id
      WHERE access.user_id = auth.uid()
        AND lecturer.is_active
        AND lecturer.staff_role = 'lecturer';
      IF NOT FOUND THEN
        RAISE EXCEPTION 'This account is not linked to an active lecturer profile.'
          USING ERRCODE = '42501';
      END IF;
      NEW.lecturer_name := v_lecturer_name;
      NEW.is_published := FALSE;
      NEW.approval_status := 'pending';
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF v_is_admin THEN
    IF NEW.approval_status = 'rejected' THEN
      NEW.is_published := FALSE;
      UPDATE public.lecturer_academic_submissions
      SET reviewed_by = auth.uid(), reviewed_at = NOW(), updated_at = NOW()
      WHERE item_id = OLD.id;
    ELSIF NEW.is_published THEN
      NEW.approval_status := 'approved';
      UPDATE public.lecturer_academic_submissions
      SET reviewed_by = auth.uid(), reviewed_at = NOW(), updated_at = NOW()
      WHERE item_id = OLD.id;
    ELSIF OLD.is_published THEN
      NEW.approval_status := 'draft';
      UPDATE public.lecturer_academic_submissions
      SET reviewed_by = auth.uid(), reviewed_at = NOW(), updated_at = NOW()
      WHERE item_id = OLD.id;
    END IF;
  ELSE
    SELECT lecturer.id, lecturer.full_name INTO v_lecturer_id, v_lecturer_name
    FROM public.lecturer_academic_submissions submission
    JOIN public.lecturer_portal_access access
      ON access.user_id = submission.user_id
     AND access.lecturer_id = submission.lecturer_id
    JOIN public.lecturers lecturer ON lecturer.id = submission.lecturer_id
    WHERE submission.item_id = OLD.id
      AND submission.user_id = auth.uid()
      AND lecturer.is_active
      AND lecturer.staff_role = 'lecturer';
    IF NOT FOUND OR OLD.approval_status NOT IN ('pending', 'rejected') THEN
      RAISE EXCEPTION 'Lecturers may only revise their own pending or rejected submissions.'
        USING ERRCODE = '42501';
    END IF;
    NEW.lecturer_name := v_lecturer_name;
    NEW.is_published := FALSE;
    NEW.approval_status := 'pending';
    UPDATE public.lecturer_academic_submissions
    SET submitted_at = NOW(), reviewed_by = NULL, reviewed_at = NULL, updated_at = NOW()
    WHERE item_id = OLD.id;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_lecturer_academic_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_lecturer_id UUID;
BEGIN
  IF public.has_admin_role(ARRAY['main_admin', 'content_admin', 'portfolio_manager']) THEN
    RETURN NEW;
  END IF;

  SELECT access.lecturer_id INTO v_lecturer_id
  FROM public.lecturer_portal_access access
  JOIN public.lecturers lecturer ON lecturer.id = access.lecturer_id
  WHERE access.user_id = auth.uid()
    AND lecturer.is_active
    AND lecturer.staff_role = 'lecturer';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This account is not linked to an active lecturer profile.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.lecturer_academic_submissions (item_id, user_id, lecturer_id)
  VALUES (NEW.id, auth.uid(), v_lecturer_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_lecturer_academic_item ON public.academic_items;
CREATE TRIGGER guard_lecturer_academic_item
  BEFORE INSERT OR UPDATE ON public.academic_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_lecturer_academic_item();
DROP TRIGGER IF EXISTS record_lecturer_academic_submission ON public.academic_items;
CREATE TRIGGER record_lecturer_academic_submission
  AFTER INSERT ON public.academic_items
  FOR EACH ROW EXECUTE FUNCTION public.record_lecturer_academic_submission();

CREATE OR REPLACE FUNCTION public.link_lecturer_portal_account(
  p_email TEXT,
  p_lecturer_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_user_id UUID;
BEGIN
  IF auth.uid() IS NULL
    OR NOT public.has_admin_role(ARRAY['main_admin']) THEN
    RAISE EXCEPTION 'Only a main administrator can grant lecturer portal access.'
      USING ERRCODE = '42501';
  END IF;
  IF p_email IS NULL OR length(trim(p_email)) = 0 THEN
    RAISE EXCEPTION 'Enter the lecturer email used to sign in.'
      USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.lecturers lecturer
    WHERE lecturer.id = p_lecturer_id
      AND lecturer.staff_role = 'lecturer'
      AND lecturer.is_active
  ) THEN
    RAISE EXCEPTION 'Select an active lecturer profile.'
      USING ERRCODE = '22023';
  END IF;

  SELECT user_record.id INTO v_user_id
  FROM auth.users user_record
  WHERE lower(user_record.email) = lower(trim(p_email))
    AND user_record.email_confirmed_at IS NOT NULL;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No verified Supabase account matches that email. Ask the lecturer to sign in to the Lecturer Portal first.'
      USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.lecturer_portal_access access
    WHERE access.lecturer_id = p_lecturer_id
      AND access.user_id <> v_user_id
  ) THEN
    RAISE EXCEPTION 'That lecturer profile is already linked to another account.'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.lecturer_portal_access (user_id, lecturer_id, email, granted_by)
  VALUES (v_user_id, p_lecturer_id, lower(trim(p_email)), auth.uid())
  ON CONFLICT (user_id) DO UPDATE SET
    lecturer_id = EXCLUDED.lecturer_id,
    email = EXCLUDED.email,
    granted_by = EXCLUDED.granted_by;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_lecturer_academic_item() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_lecturer_academic_submission() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.link_lecturer_portal_account(TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_lecturer_portal_account(TEXT, UUID) TO authenticated;
