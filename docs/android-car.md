# Notch on Android — Pocket Notch

Pocket Notch is the full mobile shell: the same panels as desktop (compact layout), with native **Car** logging and Supabase sync for integrations that need desktop OAuth or SSH.

| Area | On phone |
|------|----------|
| Today, weather, air, calendar, clock | Live APIs + Supabase calendar |
| Spotify, GitHub, Strava | Read-only from Supabase (desktop must run & sync) |
| Markets | Live crypto (CoinGecko); stocks from Supabase or watchlist |
| Mint / Pi / Cursor | SSH stats & usage from Supabase |
| Home | 2D floor plan (3D on desktop) |
| Car | Native OBD + GPS (this doc) |
| People | Clerk + Supabase (same as desktop) |
| Controls, browser media | Desktop-only; explanatory panels on phone |

Sign in with the same **Clerk** account as desktop so `app_kv_snapshots` and car trips use your RLS user. Settings (watchlist, location, theme, …) pull from Supabase when newer than the local copy.

## Car — OBD + GPS drives

### Prerequisites

- Android Studio + SDK (API 33+ recommended)
- Mazda OBD adapter paired in **system Bluetooth** (e.g. Android-Vlink)
- Node 20+ in the Notch repo root

## Build & run

```bash
npm install
npm run build
npx cap sync android
npm run open:android
```

In Android Studio: run on a physical phone (Bluetooth OBD does not work on emulators).

For local UI dev in a browser: open `http://127.0.0.1:5173/#/mobile/car` after `npm run dev:web`.

## Permissions

On first drive:

- **Bluetooth** — connect to bonded ELM327 adapter
- **Location** — GPS path for trip maps (foreground + while logging)
- **Notifications** — foreground service while OBD session is active

## Logging a drive

1. Open **Car → Travel**.
2. **Pair / connect** (uses bonded device whose name contains `Vlink`, or first bonded device).
3. **Start drive** — native foreground service runs **adaptive PID polling** (fast/medium/slow tiers, capability discovery from `0100`–`01E0` bitmaps, nullable readings). GPS in the service (~400 ms / 2 m path; each OBD row gets lat/lng). End-of-trip **JSON** export includes per-PID timestamps, DTC bookends (when captured on web fallback), and analytics.
4. **End & save** — trip stored in Capacitor Preferences and queued for sync.

New trips appear in journey history (merged with desktop session data for the Mazda 6).

## Sync to Supabase (desktop + phone)

1. Complete [Clerk + Supabase](./clerk-supabase.md) (Clerk provider on Supabase, env vars, **migration v9**, RLS in `docs/supabase-clerk-rls.sql`).
2. **Sign in** — top-right **Sign in** in the app header, or **Car → Travel → Account**. Rebuild the APK if you do not see auth (needs `VITE_CLERK_PUBLISHABLE_KEY` in `.env` at build time).
3. Use the same Clerk account on desktop Notch.
4. After **End & save**, the app auto-uploads pending trips when signed in. Or tap **Retry upload**.
5. On desktop: **Car → Travel → Refresh journeys** (or reopen the car page).

Legacy LAN sync (`npm run car:sync-server` + PC URL) is deprecated — only use if you cannot use Supabase yet.

Optional export for dev fixtures:

```bash
npm run sync:car-db
```

Writes `src/data/mobile-trips-db.json` from Postgres (`DATABASE_URL`).

## Plugin

Local Capacitor plugin: `capacitor-plugins/notch-vehicle` (`@notch/vehicle`).

- Java: Bluetooth SPP, `transceive` for ELM commands, optional foreground `NotchDriveService`.
- TypeScript: `src/lib/car-mobile-drive.ts` assembles trips (GPS + samples from native on Android).
- Native drive loop in `NotchVehiclePlugin` + GPS in `NotchDriveService` — survives screen-off; JS only requests location permission on Android.

## Notes (Mazda 6 GH)

- Fuel level PID **012F** is often missing on this ECU; UI may show em dash.
- Do not rely on PID **0131** for odometer on this adapter clone.