-- GEOSOC elections: public election details and private, one-person-one-ballot voting.
-- Run in Supabase SQL Editor after schema.sql.

CREATE TABLE IF NOT EXISTS public.elections (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title             TEXT        NOT NULL,
  description       TEXT,
  starts_at         TIMESTAMPTZ NOT NULL,
  ends_at           TIMESTAMPTZ NOT NULL,
  status            TEXT        NOT NULL DEFAULT 'draft'
                                CHECK (status IN ('draft', 'published', 'closed')),
  results_published BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.election_positions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id UUID        NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  title       TEXT        NOT NULL,
  order_index INTEGER     NOT NULL DEFAULT 0,
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  UNIQUE (id, election_id),
  UNIQUE (election_id, title)
);

CREATE TABLE IF NOT EXISTS public.election_candidates (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id UUID        NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  position_id UUID        NOT NULL,
  full_name   TEXT        NOT NULL,
  manifesto   TEXT,
  photo_url   TEXT,
  order_index INTEGER     NOT NULL DEFAULT 0,
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  FOREIGN KEY (position_id, election_id)
    REFERENCES public.election_positions(id, election_id) ON DELETE CASCADE,
  UNIQUE (id, election_id, position_id)
);

-- This eligibility marker is deliberately separate from ballot selections.
CREATE TABLE IF NOT EXISTS public.election_voter_marks (
  election_id UUID        NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  voter_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  marked_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (election_id, voter_id)
);

-- Ballots and selections contain no voter identifier.
CREATE TABLE IF NOT EXISTS public.election_ballots (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id UUID        NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  UNIQUE (id, election_id)
);

CREATE TABLE IF NOT EXISTS public.election_ballot_selections (
  ballot_id   UUID NOT NULL,
  election_id UUID NOT NULL,
  position_id UUID NOT NULL,
  candidate_id UUID NOT NULL,
  PRIMARY KEY (ballot_id, position_id),
  FOREIGN KEY (ballot_id, election_id)
    REFERENCES public.election_ballots(id, election_id) ON DELETE CASCADE,
  FOREIGN KEY (position_id, election_id)
    REFERENCES public.election_positions(id, election_id),
  FOREIGN KEY (candidate_id, election_id, position_id)
    REFERENCES public.election_candidates(id, election_id, position_id)
);

ALTER TABLE public.elections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.election_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.election_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.election_voter_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.election_ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.election_ballot_selections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published elections" ON public.elections;
DROP POLICY IF EXISTS "Main admin read elections" ON public.elections;
DROP POLICY IF EXISTS "Main admin create draft elections" ON public.elections;
DROP POLICY IF EXISTS "Main admin update elections" ON public.elections;
DROP POLICY IF EXISTS "Main admin delete draft elections" ON public.elections;
DROP POLICY IF EXISTS "Public read published election positions" ON public.election_positions;
DROP POLICY IF EXISTS "Main admin manage election positions" ON public.election_positions;
DROP POLICY IF EXISTS "Main admin read election positions" ON public.election_positions;
DROP POLICY IF EXISTS "Public read published election candidates" ON public.election_candidates;
DROP POLICY IF EXISTS "Main admin manage election candidates" ON public.election_candidates;
DROP POLICY IF EXISTS "Main admin read election candidates" ON public.election_candidates;

CREATE POLICY "Public read published elections" ON public.elections
  FOR SELECT TO anon, authenticated USING (status IN ('published', 'closed'));
CREATE POLICY "Main admin read elections" ON public.elections
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']));
CREATE POLICY "Main admin create draft elections" ON public.elections
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['main_admin']) AND status = 'draft');
CREATE POLICY "Main admin update elections" ON public.elections
  FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin']));
CREATE POLICY "Main admin delete draft elections" ON public.elections
  FOR DELETE TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']) AND status = 'draft');

CREATE POLICY "Public read published election positions" ON public.election_positions
  FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.elections e
    WHERE e.id = election_id AND e.status IN ('published', 'closed')
  ) AND is_active);
CREATE POLICY "Main admin manage election positions" ON public.election_positions
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']) AND EXISTS (
    SELECT 1 FROM public.elections e WHERE e.id = election_id AND e.status = 'draft'
  ))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin']) AND EXISTS (
    SELECT 1 FROM public.elections e WHERE e.id = election_id AND e.status = 'draft'
  ));
CREATE POLICY "Main admin read election positions" ON public.election_positions
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']));

CREATE POLICY "Public read published election candidates" ON public.election_candidates
  FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.elections e
    WHERE e.id = election_id AND e.status IN ('published', 'closed')
  ) AND is_active);
CREATE POLICY "Main admin manage election candidates" ON public.election_candidates
  FOR ALL TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']) AND EXISTS (
    SELECT 1 FROM public.elections e WHERE e.id = election_id AND e.status = 'draft'
  ))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin']) AND EXISTS (
    SELECT 1 FROM public.elections e WHERE e.id = election_id AND e.status = 'draft'
  ));
CREATE POLICY "Main admin read election candidates" ON public.election_candidates
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin']));

GRANT SELECT ON public.elections, public.election_positions, public.election_candidates
  TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.elections, public.election_positions, public.election_candidates
  TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_election_state_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Only draft elections can be deleted.';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status = 'closed' AND NEW.status <> 'closed' THEN
    RAISE EXCEPTION 'A closed election cannot be reopened.';
  END IF;
  IF OLD.status = 'published' AND NEW.status = 'draft' THEN
    RAISE EXCEPTION 'A published election cannot be returned to draft.';
  END IF;
  IF OLD.status = 'draft' AND NEW.status = 'published' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.election_positions p
      WHERE p.election_id = OLD.id AND p.is_active
    ) OR EXISTS (
      SELECT 1 FROM public.election_positions p
      WHERE p.election_id = OLD.id AND p.is_active
        AND NOT EXISTS (
          SELECT 1 FROM public.election_candidates c
          WHERE c.position_id = p.id AND c.election_id = OLD.id AND c.is_active
        )
    ) THEN
      RAISE EXCEPTION 'Add at least one candidate for every active position before publishing.';
    END IF;
  END IF;
  IF OLD.status <> 'draft' AND (
    NEW.title IS DISTINCT FROM OLD.title
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.starts_at IS DISTINCT FROM OLD.starts_at
    OR NEW.ends_at IS DISTINCT FROM OLD.ends_at
  ) THEN
    RAISE EXCEPTION 'Election details and dates cannot be changed after publishing.';
  END IF;
  IF NEW.results_published AND NEW.status <> 'closed' THEN
    RAISE EXCEPTION 'Close the election before publishing results.';
  END IF;
  IF OLD.results_published AND NOT NEW.results_published THEN
    RAISE EXCEPTION 'Published results cannot be withdrawn.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_election_state_changes ON public.elections;
CREATE TRIGGER enforce_election_state_changes
  BEFORE UPDATE OR DELETE ON public.elections
  FOR EACH ROW EXECUTE FUNCTION public.enforce_election_state_changes();
REVOKE ALL ON FUNCTION public.enforce_election_state_changes() FROM PUBLIC;

-- No client role can read or modify voter marks or ballots directly.
REVOKE ALL ON public.election_voter_marks, public.election_ballots,
  public.election_ballot_selections FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_election_voter_status(p_election_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_eligible BOOLEAN;
  v_has_voted BOOLEAN;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in with your registered member email to check voting access.'
      USING ERRCODE = '28000';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.members m
    WHERE m.status = 'active' AND lower(m.email) = v_email
  ) INTO v_eligible;

  SELECT EXISTS (
    SELECT 1 FROM public.election_voter_marks mark
    WHERE mark.election_id = p_election_id AND mark.voter_id = v_user_id
  ) INTO v_has_voted;

  RETURN jsonb_build_object('eligible', v_eligible, 'has_voted', v_has_voted);
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_election_ballot(
  p_election_id UUID,
  p_selections JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_expected_count INTEGER;
  v_valid_count INTEGER;
  v_unique_position_count INTEGER;
  v_ballot_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in with your registered member email before voting.'
      USING ERRCODE = '28000';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.members m
    WHERE m.status = 'active' AND lower(m.email) = v_email
  ) THEN
    RAISE EXCEPTION 'Only approved active members can vote.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.elections e
    WHERE e.id = p_election_id
      AND e.status = 'published'
      AND NOW() >= e.starts_at
      AND NOW() < e.ends_at
  ) THEN
    RAISE EXCEPTION 'This election is not currently accepting ballots.'
      USING ERRCODE = '22023';
  END IF;

  IF p_selections IS NULL OR jsonb_typeof(p_selections) <> 'array' THEN
    RAISE EXCEPTION 'Select one candidate for every active position.'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_expected_count
  FROM public.election_positions p
  WHERE p.election_id = p_election_id AND p.is_active;

  SELECT count(*), count(DISTINCT s.position_id)
    INTO v_valid_count, v_unique_position_count
  FROM jsonb_to_recordset(p_selections) AS s(position_id UUID, candidate_id UUID)
  JOIN public.election_positions p
    ON p.id = s.position_id AND p.election_id = p_election_id AND p.is_active
  JOIN public.election_candidates c
    ON c.id = s.candidate_id AND c.position_id = p.id
      AND c.election_id = p_election_id AND c.is_active;

  IF v_expected_count = 0
    OR jsonb_array_length(p_selections) <> v_expected_count
    OR v_valid_count <> v_expected_count
    OR v_unique_position_count <> v_expected_count THEN
    RAISE EXCEPTION 'Select exactly one valid candidate for every active position.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.election_voter_marks (election_id, voter_id)
  VALUES (p_election_id, v_user_id);

  INSERT INTO public.election_ballots (election_id)
  VALUES (p_election_id)
  RETURNING id INTO v_ballot_id;

  INSERT INTO public.election_ballot_selections
    (ballot_id, election_id, position_id, candidate_id)
  SELECT v_ballot_id, p_election_id, s.position_id, s.candidate_id
  FROM jsonb_to_recordset(p_selections) AS s(position_id UUID, candidate_id UUID);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_published_election_results(p_election_id UUID)
RETURNS TABLE (
  position_id UUID,
  position_title TEXT,
  position_order INTEGER,
  candidate_id UUID,
  candidate_name TEXT,
  candidate_photo_url TEXT,
  candidate_order INTEGER,
  vote_count BIGINT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.id, p.title, p.order_index, c.id, c.full_name, c.photo_url, c.order_index,
         count(selection.ballot_id)
  FROM public.elections e
  JOIN public.election_positions p ON p.election_id = e.id AND p.is_active
  JOIN public.election_candidates c
    ON c.position_id = p.id AND c.election_id = e.id AND c.is_active
  LEFT JOIN public.election_ballot_selections selection
    ON selection.candidate_id = c.id AND selection.election_id = e.id
  WHERE e.id = p_election_id AND e.status = 'closed' AND e.results_published
  GROUP BY p.id, p.title, p.order_index, c.id, c.full_name, c.photo_url, c.order_index
  ORDER BY p.order_index, c.order_index, c.full_name;
$$;

REVOKE ALL ON FUNCTION public.get_election_voter_status(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_election_ballot(UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_published_election_results(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_election_voter_status(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_election_ballot(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_published_election_results(UUID) TO anon, authenticated;
