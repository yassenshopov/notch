-- Run once in Supabase SQL Editor after enabling Clerk as a third-party auth provider.
-- Requires migration v8 (clerk_user_id on app_kv_snapshots).

ALTER TABLE public.app_kv_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_kv_select_own" ON public.app_kv_snapshots;
DROP POLICY IF EXISTS "app_kv_insert_own" ON public.app_kv_snapshots;
DROP POLICY IF EXISTS "app_kv_update_own" ON public.app_kv_snapshots;
DROP POLICY IF EXISTS "app_kv_delete_own" ON public.app_kv_snapshots;

CREATE POLICY "app_kv_select_own"
ON public.app_kv_snapshots
FOR SELECT
TO authenticated
USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY "app_kv_insert_own"
ON public.app_kv_snapshots
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY "app_kv_update_own"
ON public.app_kv_snapshots
FOR UPDATE
TO authenticated
USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id)
WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY "app_kv_delete_own"
ON public.app_kv_snapshots
FOR DELETE
TO authenticated
USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

-- Car trips (migration v9: clerk_user_id on PK)
ALTER TABLE public.car_vehicle_trips ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "car_trips_select_own" ON public.car_vehicle_trips;
DROP POLICY IF EXISTS "car_trips_insert_own" ON public.car_vehicle_trips;
DROP POLICY IF EXISTS "car_trips_update_own" ON public.car_vehicle_trips;
DROP POLICY IF EXISTS "car_trips_delete_own" ON public.car_vehicle_trips;

CREATE POLICY "car_trips_select_own"
ON public.car_vehicle_trips
FOR SELECT
TO authenticated
USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY "car_trips_insert_own"
ON public.car_vehicle_trips
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY "car_trips_update_own"
ON public.car_vehicle_trips
FOR UPDATE
TO authenticated
USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id)
WITH CHECK ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);

CREATE POLICY "car_trips_delete_own"
ON public.car_vehicle_trips
FOR DELETE
TO authenticated
USING ((SELECT auth.jwt() ->> 'sub') = clerk_user_id);