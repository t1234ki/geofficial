-- Run this once in Supabase SQL Editor after schema.sql.
-- Birthday announcements store only the month and day, not the birth year.

CREATE TABLE IF NOT EXISTS public.birthdays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 120),
  birth_month SMALLINT NOT NULL CHECK (birth_month BETWEEN 1 AND 12),
  birth_day SMALLINT NOT NULL,
  image_url TEXT NOT NULL,
  image_path TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT birthdays_valid_month_day CHECK (
    birth_day BETWEEN 1 AND CASE
      WHEN birth_month = 2 THEN 29
      WHEN birth_month IN (4, 6, 9, 11) THEN 30
      ELSE 31
    END
  )
);

CREATE INDEX IF NOT EXISTS birthdays_month_day_active_idx
  ON public.birthdays (birth_month, birth_day)
  WHERE is_active = TRUE;

ALTER TABLE public.birthdays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active birthdays" ON public.birthdays;
DROP POLICY IF EXISTS "Admins manage birthdays" ON public.birthdays;
CREATE POLICY "Public read active birthdays" ON public.birthdays
  FOR SELECT TO anon, authenticated USING (is_active);
CREATE POLICY "Admins manage birthdays" ON public.birthdays
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'content_admin']));

GRANT SELECT ON TABLE public.birthdays TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.birthdays TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'birthday-photos',
  'birthday-photos',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read birthday photos" ON storage.objects;
DROP POLICY IF EXISTS "Admins upload birthday photos" ON storage.objects;
DROP POLICY IF EXISTS "Admins delete birthday photos" ON storage.objects;
CREATE POLICY "Public read birthday photos" ON storage.objects
  FOR SELECT TO anon USING (bucket_id = 'birthday-photos');
CREATE POLICY "Admins upload birthday photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'birthday-photos'
    AND public.has_admin_role(ARRAY['main_admin', 'content_admin'])
  );
CREATE POLICY "Admins delete birthday photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'birthday-photos'
    AND public.has_admin_role(ARRAY['main_admin', 'content_admin'])
  );
