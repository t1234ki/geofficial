-- ─────────────────────────────────────────────────────────────────────────────
--  GEOSOC UCC — Supabase Database Schema
--  Run this in: Supabase dashboard → SQL Editor → New query → Run
--  Afterward, run elections-migration.sql to enable member voting and election management.
--  Run student-services-migration.sql for the member portal, event registration, reminders, and academic hub.
-- ─────────────────────────────────────────────────────────────────────────────


-- ── 1. TABLES ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS members (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name    TEXT        NOT NULL,
  student_id   TEXT        UNIQUE NOT NULL,
  email        TEXT        UNIQUE NOT NULL,
  phone        TEXT,
  level        INTEGER     CHECK (level IN (100, 200, 300, 400)),
  programme    TEXT,
  status       TEXT        DEFAULT 'pending' CHECK (status IN ('pending','active','inactive')),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  title        TEXT        NOT NULL,
  description  TEXT,
  category     TEXT        NOT NULL, -- 'field-trip' | 'workshop' | 'annual' | 'seminar' | 'cultural'
  event_date   DATE        NOT NULL,
  event_time   TIME,
  location     TEXT,
  capacity     INTEGER     CHECK (capacity IS NULL OR capacity >= 0),
  reminder_hours_before INTEGER NOT NULL DEFAULT 24 CHECK (reminder_hours_before BETWEEN 0 AND 168),
  featured     BOOLEAN     DEFAULT FALSE,
  image_url    TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resources (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  title        TEXT        NOT NULL,
  description  TEXT,
  category     TEXT        NOT NULL, -- 'past-paper' | 'notes' | 'journal' | 'report' | 'link'
  file_url     TEXT,        -- Supabase Storage URL for PDFs
  external_url TEXT,        -- for 'link' category
  file_size    TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  first_name   TEXT        NOT NULL,
  last_name    TEXT        NOT NULL,
  email        TEXT        NOT NULL,
  subject      TEXT        NOT NULL,
  message      TEXT        NOT NULL,
  is_read      BOOLEAN     DEFAULT FALSE,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gallery (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  title        TEXT        NOT NULL,
  image_url    TEXT        NOT NULL,  -- Supabase Storage URL
  category     TEXT        NOT NULL,  -- 'field-trip' | 'events' | 'workshops' | 'geo-night'
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS executives (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name    TEXT        NOT NULL,
  role         TEXT        NOT NULL,
  level        INTEGER,
  programme    TEXT,
  photo_url    TEXT,        -- Supabase Storage URL
  bio          TEXT,
  contact_email TEXT,
  social_url   TEXT,
  is_active    BOOLEAN     NOT NULL DEFAULT TRUE,
  term_start   DATE,
  term_end     DATE,
  order_index  INTEGER     DEFAULT 0,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lecturers (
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

ALTER TABLE lecturers ADD COLUMN IF NOT EXISTS staff_role TEXT NOT NULL DEFAULT 'lecturer'
  CHECK (staff_role IN ('dean', 'hod', 'patron', 'lecturer', 'staff'));

ALTER TABLE executives ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE executives ADD COLUMN IF NOT EXISTS contact_email TEXT;
ALTER TABLE executives ADD COLUMN IF NOT EXISTS social_url TEXT;
ALTER TABLE executives ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE executives ADD COLUMN IF NOT EXISTS term_start DATE;
ALTER TABLE executives ADD COLUMN IF NOT EXISTS term_end DATE;

CREATE TABLE IF NOT EXISTS announcements (
  id                 UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  title              TEXT        NOT NULL,
  slug               TEXT        NOT NULL UNIQUE,
  summary            TEXT,
  content            TEXT        NOT NULL,
  category           TEXT        NOT NULL DEFAULT 'announcement',
  featured_image_url TEXT,
  author_name        TEXT,
  status             TEXT        NOT NULL DEFAULT 'draft'
                                  CHECK (status IN ('draft', 'published', 'archived')),
  featured           BOOLEAN     NOT NULL DEFAULT FALSE,
  published_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS announcements_publication_idx
  ON announcements (published_at DESC)
  WHERE status = 'published';

CREATE TABLE IF NOT EXISTS admin_users (
  user_id    UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      TEXT        NOT NULL UNIQUE,
  role       TEXT        NOT NULL CHECK (role IN (
    'main_admin', 'content_admin', 'portfolio_manager',
    'committee_coordinator', 'read_only'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.has_admin_role(allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE user_id = auth.uid()
      AND role = ANY (allowed_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.has_admin_role(TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_admin_role(TEXT[]) TO authenticated;


-- ── 2. ROW LEVEL SECURITY ─────────────────────────────────────────────────────

ALTER TABLE members    ENABLE ROW LEVEL SECURITY;
ALTER TABLE events     ENABLE ROW LEVEL SECURITY;
ALTER TABLE resources  ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages   ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery    ENABLE ROW LEVEL SECURITY;
ALTER TABLE executives ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE lecturers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read events" ON events;
DROP POLICY IF EXISTS "Public read resources" ON resources;
DROP POLICY IF EXISTS "Public read gallery" ON gallery;
DROP POLICY IF EXISTS "Public read executives" ON executives;
DROP POLICY IF EXISTS "Public read lecturers" ON lecturers;
DROP POLICY IF EXISTS "Public read published announcements" ON announcements;
DROP POLICY IF EXISTS "Public insert members" ON members;
DROP POLICY IF EXISTS "Public insert messages" ON messages;
DROP POLICY IF EXISTS "Admin all members" ON members;
DROP POLICY IF EXISTS "Admin all events" ON events;
DROP POLICY IF EXISTS "Admin all resources" ON resources;
DROP POLICY IF EXISTS "Admin all messages" ON messages;
DROP POLICY IF EXISTS "Admin all gallery" ON gallery;
DROP POLICY IF EXISTS "Admin all executives" ON executives;
DROP POLICY IF EXISTS "Admin all announcements" ON announcements;
DROP POLICY IF EXISTS "Read members as authorised admin" ON members;
DROP POLICY IF EXISTS "Manage members as main admin" ON members;
DROP POLICY IF EXISTS "Read events as authorised admin" ON events;
DROP POLICY IF EXISTS "Manage events as content admin" ON events;
DROP POLICY IF EXISTS "Read resources as authorised admin" ON resources;
DROP POLICY IF EXISTS "Manage resources as content admin" ON resources;
DROP POLICY IF EXISTS "Read messages as authorised admin" ON messages;
DROP POLICY IF EXISTS "Manage messages as main admin" ON messages;
DROP POLICY IF EXISTS "Read gallery as authorised admin" ON gallery;
DROP POLICY IF EXISTS "Manage gallery as content admin" ON gallery;
DROP POLICY IF EXISTS "Read executives as authorised admin" ON executives;
DROP POLICY IF EXISTS "Manage executives as portfolio manager" ON executives;
DROP POLICY IF EXISTS "Read lecturers as authorised admin" ON lecturers;
DROP POLICY IF EXISTS "Manage lecturers as portfolio manager" ON lecturers;
DROP POLICY IF EXISTS "Read announcements as authorised admin" ON announcements;
DROP POLICY IF EXISTS "Manage announcements as content admin" ON announcements;
DROP POLICY IF EXISTS "Read own admin role" ON admin_users;
DROP POLICY IF EXISTS "Read admin roles as main admin" ON admin_users;
DROP POLICY IF EXISTS "Create admin roles as main admin" ON admin_users;
DROP POLICY IF EXISTS "Update admin roles as main admin" ON admin_users;
DROP POLICY IF EXISTS "Revoke admin roles as main admin" ON admin_users;

-- Public (anon) can read events, resources, gallery, lecturers, executives
CREATE POLICY "Public read events"     ON events     FOR SELECT TO anon USING (true);
CREATE POLICY "Public read resources"  ON resources  FOR SELECT TO anon USING (true);
CREATE POLICY "Public read gallery"    ON gallery    FOR SELECT TO anon USING (true);
CREATE POLICY "Public read executives" ON executives FOR SELECT TO anon USING (true);
CREATE POLICY "Public read lecturers" ON lecturers FOR SELECT TO anon USING (is_active = true);
CREATE POLICY "Public read published announcements" ON announcements
  FOR SELECT TO anon USING (
    status = 'published' AND (published_at IS NULL OR published_at <= NOW())
  );

-- Public can submit membership applications and contact messages
CREATE POLICY "Public insert members"  ON members  FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Public insert messages" ON messages FOR INSERT TO anon WITH CHECK (true);

CREATE POLICY "Read members as authorised admin" ON members
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'read_only']));
CREATE POLICY "Manage members as main admin" ON members
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin']));

CREATE POLICY "Read events as authorised admin" ON events
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin', 'read_only']));
CREATE POLICY "Manage events as content admin" ON events
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'content_admin']));

CREATE POLICY "Read resources as authorised admin" ON resources
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin', 'read_only']));
CREATE POLICY "Manage resources as content admin" ON resources
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'content_admin']));

CREATE POLICY "Read messages as authorised admin" ON messages
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'read_only']));
CREATE POLICY "Manage messages as main admin" ON messages
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin']));

CREATE POLICY "Read gallery as authorised admin" ON gallery
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin', 'read_only']));
CREATE POLICY "Manage gallery as content admin" ON gallery
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'content_admin']));

CREATE POLICY "Read executives as authorised admin" ON executives
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager', 'read_only']));
CREATE POLICY "Manage executives as portfolio manager" ON executives
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']));

CREATE POLICY "Read lecturers as authorised admin" ON lecturers
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager', 'read_only']));
CREATE POLICY "Manage lecturers as portfolio manager" ON lecturers
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']));

CREATE POLICY "Read announcements as authorised admin" ON announcements
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY[
    'main_admin', 'content_admin', 'committee_coordinator', 'read_only'
  ]));
CREATE POLICY "Manage announcements as content admin" ON announcements
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'content_admin']));

CREATE POLICY "Read own admin role" ON admin_users
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Read admin roles as main admin" ON admin_users
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']));
CREATE POLICY "Create admin roles as main admin" ON admin_users
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['main_admin']));
CREATE POLICY "Update admin roles as main admin" ON admin_users
  FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']) AND user_id <> auth.uid())
  WITH CHECK (public.has_admin_role(ARRAY['main_admin']));
CREATE POLICY "Revoke admin roles as main admin" ON admin_users
  FOR DELETE TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']) AND user_id <> auth.uid());

-- Table privileges are separate from RLS policies; both are required.
GRANT SELECT ON TABLE events, resources, gallery, executives, lecturers, announcements TO anon;
GRANT INSERT ON TABLE members, messages TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  members, events, resources, messages, gallery, executives, lecturers, announcements, admin_users
  TO authenticated;

-- After creating the account in Supabase Authentication → Users, run this in
-- the SQL Editor to grant it the first Main Administrator role:
-- INSERT INTO public.admin_users (user_id, email, role)
-- SELECT id, email, 'main_admin'
-- FROM auth.users
-- WHERE lower(email) = lower('admin@example.com')
-- ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role, email = EXCLUDED.email;


-- ── 3. SAMPLE SEED DATA (optional — delete if you don't want it) ──────────────

INSERT INTO events (title, description, category, event_date, location, featured) VALUES
  ('Kakum National Park Excursion',
   'A guided field study through the Kakum rainforest canopy, exploring biodiversity and ecosystem mapping techniques.',
   'field-trip', CURRENT_DATE + INTERVAL '19 days', 'Cape Coast, Ghana', false),
  ('GIS & Remote Sensing Workshop',
   'Hands-on ArcGIS and QGIS training for spatial data analysis. Beginner-friendly — certificates awarded.',
   'workshop', CURRENT_DATE + INTERVAL '26 days', 'GIS Lab, UCC', false),
  ('Geography Week 2026',
   'Five days of quizzes, exhibitions, guest lectures, environmental walks, and the celebrated Geography Night.',
   'annual', CURRENT_DATE + INTERVAL '40 days', 'UCC Main Campus', true),
  ('Volta Basin Field Study',
   'Two-day study along the Volta River basin examining hydrological processes and land-use change.',
   'field-trip', CURRENT_DATE - INTERVAL '200 days', 'Volta Region', false),
  ('Research Methods Bootcamp',
   'Intensive one-day session covering qualitative and quantitative research methods.',
   'workshop', CURRENT_DATE - INTERVAL '270 days', 'Humanities Lecture Hall, UCC', false);

INSERT INTO resources (title, description, category, file_size) VALUES
  ('GEO 301 Past Questions 2025',
   'Physical Geography III — examination questions from the 2024/25 semester.',
   'past-paper', '1.2 MB'),
  ('Climatology Lecture Notes',
   'Comprehensive notes covering climate systems, classification, and change — Sem 1.',
   'notes', '3.4 MB'),
  ('Ghana Journal of Geography Vol. 16',
   'The latest volume featuring research from UCC geography faculty and alumni.',
   'journal', '8.1 MB'),
  ('Kakum Field Report 2025',
   'Official report from GEOSOC''s 2025 Kakum National Park excursion.',
   'report', '5.7 MB'),
  ('GEO 201 Past Questions 2024',
   'Human Geography II — three years of past examination questions compiled.',
   'past-paper', '0.9 MB');

INSERT INTO resources (title, description, category, external_url) VALUES
  ('ESRI ArcGIS Online',
   'Free access to ArcGIS Online for UCC students — maps, data, and spatial analysis tools.',
   'link', 'https://www.arcgis.com'),
  ('QGIS — Free GIS Software',
   'Download the free, open-source GIS platform used widely in research and fieldwork.',
   'link', 'https://qgis.org');

INSERT INTO executives (full_name, role, level, programme, order_index) VALUES
  ('— Update me —', 'President',           400, 'BSc Geography', 1),
  ('— Update me —', 'Vice President',      400, 'BSc Geography', 2),
  ('— Update me —', 'Secretary',           300, 'BSc Geography', 3),
  ('— Update me —', 'Financial Secretary', 300, 'BSc Geography', 4),
  ('— Update me —', 'PRO',                 300, 'BSc Geography', 5),
  ('— Update me —', 'Organising Secretary',200, 'BSc Geography', 6),
  ('— Update me —', 'Webmaster',           300, 'BSc Geography', 7),
  ('— Update me —', 'Women''s Commissioner',200,'BSc Geography', 8);


-- ── 4. STORAGE BUCKETS ───────────────────────────────────────────────────────
-- Run these lines too (each as a separate query if needed):
--
-- In the Supabase dashboard → Storage → New bucket:
--   • Name: "gallery"    — Public bucket ✓
--   • Name: "resources"  — Public bucket ✓
--   • Name: "avatars"    — Public bucket ✓  (executive photos)
--   • Name: "lecturer-photos" — Public bucket ✓  (lecturer portraits)
--
-- Or run these SQL statements:
INSERT INTO storage.buckets (id, name, public) VALUES ('gallery',   'gallery',   true) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('resources', 'resources', true) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars',   'avatars',   true) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;
INSERT INTO storage.buckets (id, name, public) VALUES ('lecturer-photos', 'lecturer-photos', true) ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- Storage policies — public can read, authenticated can upload/delete
DROP POLICY IF EXISTS "Public read gallery" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload gallery" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete gallery" ON storage.objects;
DROP POLICY IF EXISTS "Public read resources" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload resources" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete resources" ON storage.objects;
DROP POLICY IF EXISTS "Public read avatars" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload avatars" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete avatars" ON storage.objects;
DROP POLICY IF EXISTS "Public read lecturer photos" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload lecturer photos" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete lecturer photos" ON storage.objects;
CREATE POLICY "Public read gallery"    ON storage.objects FOR SELECT TO anon USING (bucket_id = 'gallery');
CREATE POLICY "Admin upload gallery" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'gallery' AND public.has_admin_role(ARRAY['main_admin', 'content_admin']));
CREATE POLICY "Admin delete gallery" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'gallery' AND public.has_admin_role(ARRAY['main_admin', 'content_admin']));

CREATE POLICY "Public read resources"  ON storage.objects FOR SELECT TO anon USING (bucket_id = 'resources');
CREATE POLICY "Admin upload resources" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'resources' AND public.has_admin_role(ARRAY['main_admin', 'content_admin']));
CREATE POLICY "Admin delete resources" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'resources' AND public.has_admin_role(ARRAY['main_admin', 'content_admin']));

CREATE POLICY "Public read avatars"    ON storage.objects FOR SELECT TO anon USING (bucket_id = 'avatars');
CREATE POLICY "Admin upload avatars" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']));
CREATE POLICY "Admin delete avatars" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']));

CREATE POLICY "Public read lecturer photos" ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'lecturer-photos');
CREATE POLICY "Admin upload lecturer photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'lecturer-photos' AND public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']));
CREATE POLICY "Admin delete lecturer photos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'lecturer-photos' AND public.has_admin_role(ARRAY['main_admin', 'portfolio_manager']));
