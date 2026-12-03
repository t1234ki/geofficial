-- GEOSOC course quiz imports, authenticated attempts, and leaderboards.
-- Run in Supabase SQL Editor after schema.sql.

CREATE TABLE IF NOT EXISTS public.course_game_quizzes (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT        NOT NULL CHECK (length(trim(title)) > 0),
  course_code  TEXT        NOT NULL CHECK (length(trim(course_code)) > 0),
  course_title TEXT        NOT NULL CHECK (length(trim(course_title)) > 0),
  level        INTEGER     CHECK (level IN (100, 200, 300, 400)),
  source_path  TEXT        NOT NULL CHECK (length(trim(source_path)) > 0),
  status       TEXT        NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'published', 'archived')),
  created_by   UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS course_game_quizzes_public_idx
  ON public.course_game_quizzes (status, course_code, created_at DESC);

CREATE TABLE IF NOT EXISTS public.course_game_questions (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id         UUID        NOT NULL
                  REFERENCES public.course_game_quizzes(id) ON DELETE CASCADE,
  order_index     INTEGER     NOT NULL CHECK (order_index > 0),
  question_text   TEXT        NOT NULL CHECK (length(trim(question_text)) > 0),
  option_a        TEXT        NOT NULL CHECK (length(trim(option_a)) > 0),
  option_b        TEXT        NOT NULL CHECK (length(trim(option_b)) > 0),
  option_c        TEXT        NOT NULL CHECK (length(trim(option_c)) > 0),
  option_d        TEXT        NOT NULL CHECK (length(trim(option_d)) > 0),
  correct_option  TEXT        NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (quiz_id, order_index)
);

CREATE INDEX IF NOT EXISTS course_game_questions_quiz_idx
  ON public.course_game_questions (quiz_id, order_index);

CREATE TABLE IF NOT EXISTS public.course_game_attempts (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id      UUID        NOT NULL
               REFERENCES public.course_game_quizzes(id) ON DELETE CASCADE,
  user_id      UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score        INTEGER     NOT NULL CHECK (score >= 0),
  total        INTEGER     NOT NULL CHECK (total > 0 AND score <= total),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.course_game_player_aliases (
  user_id      UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS course_game_attempts_leaderboard_idx
  ON public.course_game_attempts (quiz_id, score DESC, completed_at ASC);

ALTER TABLE public.course_game_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_game_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_game_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_game_player_aliases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published course quizzes" ON public.course_game_quizzes;
DROP POLICY IF EXISTS "Admins read all course quizzes" ON public.course_game_quizzes;
DROP POLICY IF EXISTS "Admins insert course quizzes" ON public.course_game_quizzes;
DROP POLICY IF EXISTS "Admins update course quizzes" ON public.course_game_quizzes;
DROP POLICY IF EXISTS "Admins delete draft course quizzes" ON public.course_game_quizzes;
CREATE POLICY "Public read published course quizzes" ON public.course_game_quizzes
  FOR SELECT TO anon, authenticated USING (status = 'published');
CREATE POLICY "Admins read all course quizzes" ON public.course_game_quizzes
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin']));
CREATE POLICY "Admins insert course quizzes" ON public.course_game_quizzes
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'content_admin']));
CREATE POLICY "Admins update course quizzes" ON public.course_game_quizzes
  FOR UPDATE TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin']))
  WITH CHECK (public.has_admin_role(ARRAY['main_admin', 'content_admin']));
CREATE POLICY "Admins delete draft course quizzes" ON public.course_game_quizzes
  FOR DELETE TO authenticated
  USING (
    public.has_admin_role(ARRAY['main_admin', 'content_admin'])
    AND status = 'draft'
  );

DROP POLICY IF EXISTS "Admins read course game questions" ON public.course_game_questions;
DROP POLICY IF EXISTS "Admins manage draft course game questions" ON public.course_game_questions;
CREATE POLICY "Admins read course game questions" ON public.course_game_questions
  FOR SELECT TO authenticated
  USING (public.has_admin_role(ARRAY['main_admin', 'content_admin']));
CREATE POLICY "Admins manage draft course game questions" ON public.course_game_questions
  FOR ALL TO authenticated
  USING (
    public.has_admin_role(ARRAY['main_admin', 'content_admin'])
    AND EXISTS (
      SELECT 1 FROM public.course_game_quizzes q
      WHERE q.id = quiz_id AND q.status = 'draft'
    )
  )
  WITH CHECK (
    public.has_admin_role(ARRAY['main_admin', 'content_admin'])
    AND EXISTS (
      SELECT 1 FROM public.course_game_quizzes q
      WHERE q.id = quiz_id AND q.status = 'draft'
    )
  );

REVOKE ALL ON public.course_game_attempts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.course_game_player_aliases FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.course_game_quizzes, public.course_game_questions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.course_game_quizzes TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.course_game_quizzes, public.course_game_questions
  TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_course_game_quiz_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Only draft quizzes can be deleted.';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'published' AND NEW.status = 'draft' THEN
    RAISE EXCEPTION 'A published quiz cannot be returned to draft.';
  END IF;
  IF OLD.status = 'archived' AND NEW.status <> 'archived' THEN
    RAISE EXCEPTION 'An archived quiz cannot be reopened.';
  END IF;
  IF OLD.status <> 'draft' AND (
    NEW.id IS DISTINCT FROM OLD.id
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.course_code IS DISTINCT FROM OLD.course_code
    OR NEW.course_title IS DISTINCT FROM OLD.course_title
    OR NEW.level IS DISTINCT FROM OLD.level
    OR NEW.source_path IS DISTINCT FROM OLD.source_path
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Published or archived quiz details are locked. Create a new draft for corrections.';
  END IF;
  IF OLD.status = 'draft' AND NEW.status = 'published'
    AND NOT EXISTS (
      SELECT 1 FROM public.course_game_questions question
      WHERE question.quiz_id = OLD.id
    ) THEN
    RAISE EXCEPTION 'Add at least one valid question before publishing.';
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_course_game_quiz_changes ON public.course_game_quizzes;
CREATE TRIGGER guard_course_game_quiz_changes
  BEFORE UPDATE OR DELETE ON public.course_game_quizzes
  FOR EACH ROW EXECUTE FUNCTION public.guard_course_game_quiz_changes();

INSERT INTO storage.buckets (id, name, public)
VALUES ('quiz-sources', 'quiz-sources', false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "Admins read private quiz sources" ON storage.objects;
DROP POLICY IF EXISTS "Admins upload private quiz sources" ON storage.objects;
DROP POLICY IF EXISTS "Admins delete private quiz sources" ON storage.objects;
CREATE POLICY "Admins read private quiz sources" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'quiz-sources'
    AND public.has_admin_role(ARRAY['main_admin', 'content_admin'])
  );
CREATE POLICY "Admins upload private quiz sources" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'quiz-sources'
    AND public.has_admin_role(ARRAY['main_admin', 'content_admin'])
  );
CREATE POLICY "Admins delete private quiz sources" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'quiz-sources'
    AND public.has_admin_role(ARRAY['main_admin', 'content_admin'])
  );

CREATE OR REPLACE FUNCTION public.list_published_course_quizzes()
RETURNS TABLE (
  quiz_id UUID,
  title TEXT,
  course_code TEXT,
  course_title TEXT,
  level INTEGER,
  question_count BIGINT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT quiz.id, quiz.title, quiz.course_code, quiz.course_title, quiz.level,
         count(question.id)
  FROM public.course_game_quizzes quiz
  LEFT JOIN public.course_game_questions question ON question.quiz_id = quiz.id
  WHERE quiz.status = 'published'
  GROUP BY quiz.id
  ORDER BY quiz.course_code, quiz.title;
$$;

CREATE OR REPLACE FUNCTION public.get_course_game_questions(p_quiz_id UUID)
RETURNS TABLE (
  question_id UUID,
  question_text TEXT,
  option_a TEXT,
  option_b TEXT,
  option_c TEXT,
  option_d TEXT,
  order_index INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Sign in with a verified email to play course quizzes.'
      USING ERRCODE = '28000';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.course_game_quizzes quiz
    WHERE quiz.id = p_quiz_id AND quiz.status = 'published'
  ) THEN
    RAISE EXCEPTION 'This quiz is not available.' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT question.id, question.question_text, question.option_a, question.option_b,
         question.option_c, question.option_d, question.order_index
  FROM public.course_game_questions question
  WHERE question.quiz_id = p_quiz_id
  ORDER BY question.order_index;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_course_game_attempt(
  p_quiz_id UUID,
  p_answers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_total INTEGER;
  v_answer_count INTEGER;
  v_unique_count INTEGER;
  v_score INTEGER;
  v_attempt_id UUID;
BEGIN
  IF v_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = v_user_id AND u.email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Sign in with a verified email before submitting a quiz.'
      USING ERRCODE = '28000';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.course_game_quizzes quiz
    WHERE quiz.id = p_quiz_id AND quiz.status = 'published'
  ) THEN
    RAISE EXCEPTION 'This quiz is not accepting attempts.' USING ERRCODE = '22023';
  END IF;
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'array' THEN
    RAISE EXCEPTION 'Submit one answer for every question.'
      USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_answers) AS answer(question_id UUID, selected_option TEXT)
    WHERE answer.question_id IS NULL
      OR answer.selected_option IS NULL
      OR upper(answer.selected_option) NOT IN ('A', 'B', 'C', 'D')
  ) THEN
    RAISE EXCEPTION 'Each answer must select one of A, B, C, or D.'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::INTEGER INTO v_total
  FROM public.course_game_questions question
  WHERE question.quiz_id = p_quiz_id;

  SELECT count(*)::INTEGER,
         count(DISTINCT answer.question_id)::INTEGER,
         count(*) FILTER (
           WHERE upper(answer.selected_option) = question.correct_option
         )::INTEGER
    INTO v_answer_count, v_unique_count, v_score
  FROM jsonb_to_recordset(p_answers)
    AS answer(question_id UUID, selected_option TEXT)
  JOIN public.course_game_questions question
    ON question.id = answer.question_id AND question.quiz_id = p_quiz_id;

  IF v_total = 0 OR jsonb_array_length(p_answers) <> v_total
    OR v_answer_count <> v_total OR v_unique_count <> v_total THEN
    RAISE EXCEPTION 'Submit exactly one answer for every question in this quiz.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.course_game_attempts (quiz_id, user_id, score, total)
  VALUES (p_quiz_id, v_user_id, v_score, v_total)
  RETURNING id INTO v_attempt_id;

  INSERT INTO public.course_game_player_aliases (user_id, display_name)
  VALUES (
    v_user_id,
    'Student-' || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 16))
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN jsonb_build_object(
    'attempt_id', v_attempt_id,
    'score', v_score,
    'total', v_total,
    'percentage', round((v_score::NUMERIC / v_total) * 100, 1)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_course_game_leaderboard(
  p_quiz_id UUID,
  p_limit INTEGER DEFAULT 10
)
RETURNS TABLE (
  place BIGINT,
  display_name TEXT,
  score INTEGER,
  total INTEGER,
  completed_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 100 THEN
    RAISE EXCEPTION 'Leaderboard limit must be between 1 and 100.'
      USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.course_game_quizzes quiz
    WHERE quiz.id = p_quiz_id AND quiz.status IN ('published', 'archived')
  ) THEN
    RAISE EXCEPTION 'This quiz leaderboard is not available.'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  WITH best_attempts AS (
    SELECT DISTINCT ON (attempt.user_id)
      attempt.user_id, attempt.score, attempt.total, attempt.completed_at
    FROM public.course_game_attempts attempt
    WHERE attempt.quiz_id = p_quiz_id
    ORDER BY attempt.user_id, attempt.score DESC, attempt.completed_at ASC
  ),
  ranked AS (
    SELECT row_number() OVER (ORDER BY best.score DESC, best.completed_at ASC) AS rank,
      alias.display_name,
      best.score, best.total, best.completed_at
    FROM best_attempts best
    JOIN public.course_game_player_aliases alias ON alias.user_id = best.user_id
  )
  SELECT ranked.rank, ranked.display_name, ranked.score, ranked.total, ranked.completed_at
  FROM ranked
  ORDER BY ranked.rank
  LIMIT p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_course_game_quiz_changes() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_published_course_quizzes() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_course_game_questions(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_course_game_attempt(UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_course_game_leaderboard(UUID, INTEGER) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.list_published_course_quizzes() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_game_questions(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_course_game_attempt(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_game_leaderboard(UUID, INTEGER) TO anon, authenticated;
