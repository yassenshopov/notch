# Clerk + Supabase (Notch)

Notch uses **Supabase Postgres** for hosted data and **Clerk** for sign-in. User-scoped rows (starting with **settings** via `app_kv_snapshots`) go through the **Supabase Data API** with your Clerk session JWT so **Row Level Security** applies. Bulk Electron jobs (Strava import, Spotify history, etc.) still use `DATABASE_URL` with the pooler password — service-style, not per-request JWT.

## 1. Clerk Dashboard

1. Open [Clerk → Supabase integration](https://dashboard.clerk.com/last-active?path=integrations/supabase).
2. Activate the integration and copy your **Clerk domain** (e.g. `xxxx.clerk.accounts.dev`).

This adds `role: authenticated` to Clerk session tokens for Supabase.

## 2. Supabase Dashboard

1. **Authentication → Sign In / Providers → Add provider → Clerk**
2. Paste the Clerk domain from step 1.
3. Open the **SQL Editor** and run [`docs/supabase-clerk-rls.sql`](./supabase-clerk-rls.sql).

## 3. Environment

Add to `.env` (same values for Vite and Electron):

```env
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...

# Optional aliases (Electron main reads either form)
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Keep `DATABASE_URL` for migrations and background sync. Do **not** put the service role or DB password in the renderer.

**Android (Capacitor):** after changing env, run `npm run build:android` and reinstall. In the Clerk Dashboard, add **`https://localhost`** under **Paths → Allowed redirect URLs** (Capacitor uses `androidScheme: https`). Sign-in is in the app header and under **Car → Travel → Account**.

## 4. Runtime behavior

| State | Settings / `app_kv_snapshots` | Car trips (`car_vehicle_trips`) |
|--------|-------------------------------|----------------------------------|
| Signed in + Supabase env set | Electron uses Supabase REST with Clerk JWT (`ClerkSupabaseBridge` → IPC → `supabase-kv.cjs`) | Phone/desktop read & write via Supabase Data API + RLS (`car-supabase-trips.ts`; Electron also `supabase-car.cjs`) |
| Signed out | Local mirror + optional legacy `clerk_user_id = ''` via `pg` | Phone keeps trips on device; desktop shows bundled/mock data until sign-in |

On first sign-in, a legacy row (`clerk_user_id = ''`) is copied to your Clerk user id.

## 5. Car trips (Android → desktop)

1. Run migration **v9** (restart Electron with `DATABASE_URL` set, or apply the v9 statements from `electron/db.cjs`).
2. Re-run the **car_vehicle_trips** section of [`supabase-clerk-rls.sql`](./supabase-clerk-rls.sql) if you already applied the file earlier.
3. Trips uploaded before v9 used `clerk_user_id = ''`. Re-assign them once in the Supabase SQL editor (replace with your Clerk user id from **Settings → Clerk** or the JWT `sub`):

   ```sql
   UPDATE car_vehicle_trips
   SET clerk_user_id = 'user_xxxxxxxx'
   WHERE clerk_user_id = '' AND vehicle_id = 'mazda6';
   ```

## 6. Verify

1. Run migration v8 (starts with Electron if `DATABASE_URL` is set).
2. Sign in inside Notch.
3. Change a setting — row in Supabase should show your Clerk `sub` in `clerk_user_id`.
4. In SQL Editor: `select clerk_user_id, namespace from app_kv_snapshots;` — you should only see your user id via the API; direct SQL as `postgres` still sees all rows (expected).

## References

- [Clerk ↔ Supabase](https://clerk.com/docs/guides/development/integrations/databases/supabase)
- [Supabase third-party auth (Clerk)](https://supabase.com/docs/guides/auth/third-party/clerk)