# Clerk + Supabase

## People directory

Notch stores contacts in `notch_people` and optional calendar links in `notch_event_people`. Profile photos live in the public Storage bucket `people-images` (path `{clerk_user_id}/{person_id}.jpg`).

Apply schema (already run on the shared project when you use `node scripts/apply-supabase-people.mjs`):

- SQL: `docs/supabase-people.sql`

Use the **People** panel to add names, nicknames, emails, photos, notes, company/role, relationship, and birthday. The profile view also derives **calendar insights** from your Google events: explicit Notch links, guest email matches, and `w/` / `with` title names — including co-attendees, meeting rhythm, and one-click **suggested links**.

Link people to events from the calendar event modal (**People in Notch**) or from suggested links on a person’s profile. Links are independent of Google Calendar guests.

After pulling schema updates, re-run `node scripts/apply-supabase-people.mjs` (adds profile columns on `notch_people`).

### Import people from life-app / Notion

life-app’s old Supabase project is often offline from dev machines. Use the same **Notion People** database life-app synced:

```bash
node scripts/sync-notion-people.mjs
```

Reads `NOTION_API_KEY` from `../life-app/.env`, upserts into `notch_people` (matches by name so existing photos stay). Optional: `NOTION_PEOPLE_DATABASE_ID`, `NOTCH_CLERK_USER_ID`. If life-app Postgres/REST works:

```bash
node scripts/sync-life-app-people.mjs
```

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
# or NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (same values)

# Optional aliases (Electron main reads either form)
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Keep `DATABASE_URL` for migrations and background sync. Do **not** put the service role or DB password in the renderer.

**Android (Capacitor):** after changing env, run `npm run build:android` and reinstall. In the Clerk Dashboard, add **`https://localhost`** under **Paths → Allowed redirect URLs** (Capacitor uses `androidScheme: https`). Sign-in is in the app header and under **Car → Travel → Account**.

**Android read-only integrations:** when signed in, the phone reads `app_kv_snapshots` via RLS:

| namespace | kind | Source on desktop |
|-----------|------|-------------------|
| `spotify` | `now_playing` | Electron Spotify poll |
| `calendar` | `default` | Google Calendar sync |
| `github` | `status` | Mirrored from `github_snapshots` on each status write |
| `strava` | `status` | Mirrored from `strava_status_snapshot` on each status write |

Open Notch on desktop (signed in) periodically so KV rows refresh; pull-to-refresh on the phone re-fetches from Supabase.

**Electron (desktop):** Notch uses `@clerk/electron` so the session survives app restarts (tokens are encrypted in `%APPDATA%\\notch`). The packaged UI loads from **`notch://app`** instead of `file://`.

1. **Configure → Native applications** — turn on **Native API** (required for `@clerk/electron`). Under **Allowlist for mobile SSO redirect** (or redirect allowlist), add **`notch://app`** so Google/GitHub OAuth can return to the desktop app.
2. **Allowed origins** — there is no dashboard field; set them with the **Secret key** from [API keys](https://dashboard.clerk.com) (never commit it):

   ```bash
   curl -X PATCH https://api.clerk.com/v1/instance \
     -H "Authorization: Bearer $CLERK_SECRET_KEY" \
     -H "Content-Type: application/json" \
     -d '{"allowed_origins":["notch://app","http://127.0.0.1:5173"]}'
   ```

   `allowed_origins` replaces the whole list, so include every origin you need. OAuth deep links use the `notch://` scheme.

   On **Windows/Linux in dev**, Electron must hold a **single-instance lock** so `notch://` OAuth callbacks reach the running `notch-dev` process (not a stray second `electron.exe`). Notch requests that lock in dev on those platforms automatically.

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