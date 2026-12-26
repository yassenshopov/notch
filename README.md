# Notch

A tiny always-on-top desktop notch for Windows — weather, music, GitHub, Strava, markets, and quick controls in a frameless Electron overlay. Click-through outside the pill; expand from the top center when you need more.

## Features

### Collapsed island

Rotating **faces** (toggle each in Settings → Island): weather, battery, clock, markets, GitHub, Strava, air quality, calendar.

- **Weather** — temperature, condition icon, metrics from [Open-Meteo](https://open-meteo.com/) (no API key)
- **Spotify** — equalizer in the pill while playing; expands to full now playing (album tint, LRCLIB lyrics, transport)
- **Browser media** — YouTube / Chromium system media when Spotify is idle (title, thumbnail via SMTC)
- **GitHub** — notifications, today’s activity, contribution heatmap
- **Strava** — recent activities, route map, activity calendar, route heatmap
- **Markets** — crypto + stocks watchlist with charts
- **Live activities** — rain soon, Cursor usage alerts on the pill with priority over rotation

### Expanded panels

Settings, weather detail, Spotify, GitHub, Strava, calendar, air quality, markets, Cursor usage, and **system controls** (volume, brightness, playback device, Bluetooth on Windows via bundled `svcl`).

### Year wallpaper

**Settings → Wallpaper** generates a white desktop background with a GitHub-style **week column** heatmap for the current year (Mon→Sun): dark = days passed, light = upcoming, orange = today. Customize colors, cell size, gap, shape, and save folder; optionally apply as the Windows desktop after each regen. PNG is written to your chosen folder (default `Pictures/Notch/year-{year}-wallpaper.png`).

### Other

- **Theme** — light / dark / system
- **Location** — IP geolocation or manual lat/lon
- **Click-outside dismiss** — transparent fullscreen shell when expanded
- **Tray** — no taskbar button; Show / Quit from tray; Start Menu shortcut on launch
- **Launch at login** — on by default (Settings → App)

### Pocket Notch (Android)

Capacitor companion app: **Today** overview, weather, Spotify/GitHub/Strava/calendar (read-only via Supabase + Clerk), live **crypto** markets, Mint/Pi/Cursor snapshots from desktop, **Car** OBD drives, 2D **Home** plan, Pac-Man, people, and settings sync. OAuth, island, wallpaper, and Windows controls stay on desktop. See [`docs/android-car.md`](docs/android-car.md).

```bash
npm run build:android
npm run open:android
```

Browser dev: `npm run dev:web` → `http://127.0.0.1:5173/#/mobile/overview`.

## Stack

- Electron (frameless, transparent, always-on-top)
- React 19 + TypeScript + Vite
- Tailwind CSS v4, Motion
- Open-Meteo, ipapi.co
- Spotify Web API (OAuth loopback `127.0.0.1:43110`)
- GitHub REST (classic PAT)
- Strava API (OAuth loopback `127.0.0.1:43111`)
- Google Calendar API (OAuth loopback `127.0.0.1:43112`)
- Year wallpaper PNG generation (`pngjs` in the main process)
- Optional hosted Postgres (`DATABASE_URL`, e.g. [Supabase](https://supabase.com)) for settings sync, GitHub/Strava/calendar/markets snapshots, Spotify listening history, and SSH stats (local JSON/kv-mirror fallbacks; OAuth tokens stay on disk only)

## Prerequisites

- Node.js 20+
- Windows (primary target)
- Optional: Spotify, GitHub, and Strava credentials (see below)

## Setup

```bash
git clone https://github.com/yassenshopov/notch.git
cd notch
npm install
```

Copy `.env.example` → `.env` and fill in what you use. Restart Notch after changing `.env`.

### Postgres (Supabase)

Notch uses **plain Postgres** from Electron (`electron/db.cjs` + `pg`). Point `.env` at your [Supabase](https://supabase.com) project (**Project Settings → Database → Connection string**):

- `DATABASE_URL` — **Transaction** pooler (port `6543`) for normal queries
- `DATABASE_URL_UNPOOLED` — **Session** or **Direct** (port `5432`) for migrations and Spotify bulk import

The publishable/anon Supabase keys are for REST and auth clients only; this app needs the **database password** in the URI. For **settings sync with Clerk**, also set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` and follow [`docs/clerk-supabase.md`](docs/clerk-supabase.md). Migrations run when Electron starts. With `DATABASE_URL` set, Postgres holds **settings** (sync on save; newer copy wins on launch), **GitHub** / **Strava** snapshots, **Google Calendar** events, **markets** quotes, **Strava activity detail**, **Spotify** now playing + recent/listening history, **Spotify extended streaming history** (`spotify_streams` — import via `npm run import:spotify-history`, optional `SPOTIFY_EXTENDED_HISTORY_DIR`; live `api_recent` via Task Scheduler `npm run register:spotify-backfill-task` → every 15 min; `playback_watch` while Notch is open), **car trips** from Android, and **Mint/Pi SSH stats** — each with local `kv-mirror` fallbacks under Electron `userData`. OAuth tokens stay in local JSON only.

```bash
npm run verify:db     # migrations + pooled query
npm run sync:all-db # push settings + refresh integration snapshots (when configured)
```

OAuth tokens stay in local JSON files in either mode.

### Spotify (optional)

1. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) app
2. Redirect URI: `http://127.0.0.1:43110/callback`
3. In `.env`: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`

Connect from **Settings → Spotify**.

### GitHub (optional)

Use a token with **notifications** access (and repo read for PRs/activity). Either:

- **Fine-grained PAT** (recommended): grant this repository (or org repos you care about) **Metadata** read, **Contents** read, **Pull requests** read, and **Notifications** read on your account.
- **Classic PAT**: `notifications` scope (and `repo` if you want full private activity).

```env
GITHUB_TOKEN=ghp_...   # or github_pat_... for fine-grained
```

Restart Notch. Notifications and heatmaps use the GitHub panel / island face.

### Strava (optional)

1. [Strava API settings](https://www.strava.com/settings/api) — create an application
2. Authorization callback: `http://127.0.0.1:43111/callback`
3. In `.env`: `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REDIRECT_URI`

Connect from **Settings → Strava**. Optional token overrides are documented in `.env.example`.

### Calendar (optional)

1. [Google Cloud Console](https://console.cloud.google.com/) — create OAuth client (Desktop or Web) and enable **Google Calendar API**
2. Authorized redirect URI: `http://127.0.0.1:43112/callback`
3. In `.env`: `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `GOOGLE_CALENDAR_REDIRECT_URI`

Connect from **Settings → Google Calendar**. Optional token overrides are in `.env.example`.

### Cursor usage

Reads dashboard-style usage from your **Cursor IDE login** on this machine (`state.vscdb`). `CURSOR_API_KEY` is for Cloud Agents only, not plan usage. See `.env.example` for optional `CURSOR_SESSION_TOKEN` / `CURSOR_ACCESS_TOKEN`.

## Develop

```bash
npm run dev
```

Starts Vite and Electron against `http://localhost:5173`. The main process restarts when files under `electron/` change (`nodemon`).

```bash
npm run dev:web   # renderer only (no IPC / wallpaper / Spotify)
npm run build     # typecheck + Vite production build
npm start         # Electron against dist/ (run build first)
npm run lint
npm test
npm run test:coverage
npm run dist    # Windows NSIS installer → release/
```

GitHub Actions runs `npm run lint`, `npm run test:coverage`, `npm run build`, and `npm run check:bundle` on pushes and pull requests to `main`. It does not run `npm run verify:db`, `npm run verify:expand`, or `npm run dist` — run those locally (or add `DATABASE_URL` in CI if you want DB smoke tests).

Use **`npm run dev`** or **`npm start`** for wallpaper regen and OAuth — not the browser tab alone.

## Project layout

```
electron/          Main process, preload, ipc/, OAuth bridges, year wallpaper, settings store
src/
  components/      Notch shell, panels (weather, Spotify, GitHub, Strava, …)
  hooks/           Data polling and bridge hooks
  lib/             API types, panel routing, year wallpaper settings helpers
  config/          Settings types, defaults, persisted store
```

## Notes

- `.env` is gitignored — never commit tokens or client secrets
- **Launch at login** runs the last `npm run build` output (`dist/`), not the Vite dev server — run `npm run build` after UI changes if you rely on auto-start
- Weather icons use a trimmed Fluent Emoji Flat JSON set in the repo

## License

MIT
