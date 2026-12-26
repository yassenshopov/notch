-- Notch sleep / health sessions (Clerk JWT sub = clerk_user_id).
-- Apply with: node scripts/apply-supabase-health.mjs

CREATE TABLE IF NOT EXISTS public.notch_sleep_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_user_id text NOT NULL,
  sleep_start timestamptz NOT NULL,
  sleep_end timestamptz NOT NULL,
  deep_pct numeric(5, 2) NOT NULL DEFAULT 0,
  light_pct numeric(5, 2) NOT NULL DEFAULT 0,
  rem_pct numeric(5, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notch_sleep_sessions_end_after_start CHECK (sleep_end > sleep_start),
  CONSTRAINT notch_sleep_sessions_pct_range CHECK (
    deep_pct >= 0 AND deep_pct <= 100
    AND light_pct >= 0 AND light_pct <= 100
    AND rem_pct >= 0 AND rem_pct <= 100
    AND (deep_pct + light_pct + rem_pct) >= 99.95
    AND (deep_pct + light_pct + rem_pct) <= 100.05
  )
);

-- If the table existed with the old "<= 100" rule only, tighten to require a full 100% split.
ALTER TABLE public.notch_sleep_sessions DROP CONSTRAINT IF EXISTS notch_sleep_sessions_pct_range;
ALTER TABLE public.notch_sleep_sessions ADD CONSTRAINT notch_sleep_sessions_pct_range CHECK (
  deep_pct >= 0 AND deep_pct <= 100
  AND light_pct >= 0 AND light_pct <= 100
  AND rem_pct >= 0 AND rem_pct <= 100
  AND (deep_pct + light_pct + rem_pct) >= 99.95
  AND (deep_pct + light_pct + rem_pct) <= 100.05
);

CREATE INDEX IF NOT EXISTS idx_notch_sleep_sessions_user_end
  ON public.notch_sleep_sessions (clerk_user_id, sleep_end DESC);

ALTER TABLE public.notch_sleep_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notch_sleep_sessions TO authenticated;

DROP POLICY IF EXISTS notch_sleep_sessions_select_own ON public.notch_sleep_sessions;
DROP POLICY IF EXISTS notch_sleep_sessions_insert_own ON public.notch_sleep_sessions;
DROP POLICY IF EXISTS notch_sleep_sessions_update_own ON public.notch_sleep_sessions;
DROP POLICY IF EXISTS notch_sleep_sessions_delete_own ON public.notch_sleep_sessions;

CREATE POLICY notch_sleep_sessions_select_own ON public.notch_sleep_sessions
  FOR SELECT TO authenticated
  USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY notch_sleep_sessions_insert_own ON public.notch_sleep_sessions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY notch_sleep_sessions_update_own ON public.notch_sleep_sessions
  FOR UPDATE TO authenticated
  USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id)
  WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY notch_sleep_sessions_delete_own ON public.notch_sleep_sessions
  FOR DELETE TO authenticated
  USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);