-- GEOSOC UCC — Add separate department lecturer profiles.
-- Run this once in Supabase Dashboard → SQL Editor → New query.

CREATE TABLE IF NOT EXISTS public.lecturers (
  id              UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name       TEXT        NOT NULL,
  academic_title  TEXT        NOT NULL,
  staff_role      TEXT        NOT NULL DEFAULT 'lecturer'
                              CHECK (staff_role IN ('dean', 'hod', 'patron', 'lecturer', 'staff')),
  specialization  TEXT,
  photo_url       TEXT,
  bio             TEXT,
  contact_email   TEXT,
  is_active       BOOLEAN     NOT NULL DEFAULT TRUE,
  order_index     INTEGER     NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.lecturers ADD COLUMN IF NOT EXISTS staff_role TEXT NOT NULL DEFAULT 'lecturer'
  CHECK (staff_role IN ('dean', 'hod', 'patron', 'lecturer', 'staff'));

ALTER TABLE public.lecturers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read lecturers" ON public.lecturers;
DROP POLICY IF EXISTS "Read lecturers as authorised admin" ON public.lecturers;
DROP POLICY IF EXISTS "Manage lecturers as portfolio manager" ON public.lecturers;

CREATE POLICY "Public read lecturers" ON public.lecturers
  FOR SELECT TO anon USING (is_active = true);
CREATE POLICY "Read lecturers as authorised admin" ON public.lecturers
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager', 'read_only']));
CREATE POLICY "Manage lecturers as portfolio manager" ON public.lecturers
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']));

GRANT SELECT ON TABLE public.lecturers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.lecturers TO authenticated;

INSERT INTO storage.buckets (id, name, public)
VALUES ('lecturer-photos', 'lecturer-photos', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "Public read lecturer photos" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload lecturer photos" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete lecturer photos" ON storage.objects;

CREATE POLICY "Public read lecturer photos" ON storage.objects
  FOR SELECT TO anon USING (bucket_id = 'lecturer-photos');
CREATE POLICY "Admin upload lecturer photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'lecturer-photos'
    AND public.has_admin_role(ARRAY['main_admin', 'portfolio_manager'])
  );
CREATE POLICY "Admin delete lecturer photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'lecturer-photos'
    AND public.has_admin_role(ARRAY['main_admin', 'portfolio_manager'])
  );
