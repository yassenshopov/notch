-- Notch people directory + calendar event links (Clerk JWT sub = clerk_user_id).
-- Apply with: node scripts/apply-supabase-people.mjs

CREATE TABLE IF NOT EXISTS public.notch_people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_user_id text NOT NULL,
  name text NOT NULL,
  nicknames text[] NOT NULL DEFAULT '{}',
  email text,
  image_url text,
  company text,
  role text,
  relationship text,
  notes text,
  birthday date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS company text;
ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS role text;
ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS relationship text;
ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS birthday date;
ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS life_app_person_id uuid;
ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS notion_page_id text;
ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS pinned boolean NOT NULL DEFAULT false;
ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_notch_people_clerk_user ON public.notch_people (clerk_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notch_people_life_app
  ON public.notch_people (clerk_user_id, life_app_person_id)
  WHERE life_app_person_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_notch_people_notion_page
  ON public.notch_people (clerk_user_id, notion_page_id)
  WHERE notion_page_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notch_people_nicknames ON public.notch_people USING GIN (nicknames);

CREATE TABLE IF NOT EXISTS public.notch_event_people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_user_id text NOT NULL,
  event_id text NOT NULL,
  calendar_id text,
  person_id uuid NOT NULL REFERENCES public.notch_people (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notch_event_people_unique UNIQUE (clerk_user_id, event_id, person_id)
);

CREATE INDEX IF NOT EXISTS idx_notch_event_people_user_event
  ON public.notch_event_people (clerk_user_id, event_id);
CREATE INDEX IF NOT EXISTS idx_notch_event_people_person
  ON public.notch_event_people (clerk_user_id, person_id);

ALTER TABLE public.notch_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notch_event_people ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notch_people TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notch_event_people TO authenticated;

DROP POLICY IF EXISTS notch_people_select_own ON public.notch_people;
DROP POLICY IF EXISTS notch_people_insert_own ON public.notch_people;
DROP POLICY IF EXISTS notch_people_update_own ON public.notch_people;
DROP POLICY IF EXISTS notch_people_delete_own ON public.notch_people;

CREATE POLICY notch_people_select_own ON public.notch_people
  FOR SELECT TO authenticated
  USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY notch_people_insert_own ON public.notch_people
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY notch_people_update_own ON public.notch_people
  FOR UPDATE TO authenticated
  USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id)
  WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY notch_people_delete_own ON public.notch_people
  FOR DELETE TO authenticated
  USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

DROP POLICY IF EXISTS notch_event_people_select_own ON public.notch_event_people;
DROP POLICY IF EXISTS notch_event_people_insert_own ON public.notch_event_people;
DROP POLICY IF EXISTS notch_event_people_delete_own ON public.notch_event_people;

CREATE POLICY notch_event_people_select_own ON public.notch_event_people
  FOR SELECT TO authenticated
  USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY notch_event_people_insert_own ON public.notch_event_people
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY notch_event_people_delete_own ON public.notch_event_people
  FOR DELETE TO authenticated
  USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

-- Storage bucket for profile photos (public read).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'people-images',
  'people-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS notch_people_images_select ON storage.objects;
DROP POLICY IF EXISTS notch_people_images_insert ON storage.objects;
DROP POLICY IF EXISTS notch_people_images_update ON storage.objects;
DROP POLICY IF EXISTS notch_people_images_delete ON storage.objects;

CREATE POLICY notch_people_images_select ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'people-images');

CREATE POLICY notch_people_images_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'people-images'
    AND (storage.foldername(name))[1] = (SELECT auth.jwt() ->> 'sub')
  );

CREATE POLICY notch_people_images_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'people-images'
    AND (storage.foldername(name))[1] = (SELECT auth.jwt() ->> 'sub')
  )
  WITH CHECK (
    bucket_id = 'people-images'
    AND (storage.foldername(name))[1] = (SELECT auth.jwt() ->> 'sub')
  );

CREATE POLICY notch_people_images_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'people-images'
    AND (storage.foldername(name))[1] = (SELECT auth.jwt() ->> 'sub')
  );