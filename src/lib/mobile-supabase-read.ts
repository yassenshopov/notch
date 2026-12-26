import type { CalendarSnapshot } from "./calendar"
import type { GitHubStatus } from "./github"
import { normalizeGitHubContributions } from "./github"
import { getMobileClerkUserId, getMobileSupabaseClient } from "./supabase/mobile-access"
import { readAppKvSnapshot } from "./supabase/kv"
import type { SpotifyStatus } from "./spotify"
import type { StravaStatus } from "./strava"
import type { AppSettings } from "../config/settings"
import type { CursorStatus } from "./cursor"
import type { MarketsSnapshot } from "./markets"
import type { MintServerStatus } from "./mint"
import type { PiServerStatus } from "./pi"
import { hasElectronBridge } from "./platform/electron-bridge"
import { isPocketNotchShell } from "./platform/runtime"
import { isClerkSupabaseConfigured } from "./clerk-supabase"

export type MobileSyncMeta = {
  fromSupabase: true
  syncedAt: number | null
  stale?: boolean
}

const SPOTIFY_STALE_MS = 30 * 60_000
const CALENDAR_STALE_MS = 6 * 60 * 60_000
const GITHUB_STALE_MS = 12 * 60 * 60_000
const STRAVA_STALE_MS = 12 * 60 * 60_000
const MARKETS_STALE_MS = 30 * 60_000
const SERVER_STATS_STALE_MS = 10 * 60_000
const CURSOR_STALE_MS = 2 * 60 * 60_000
const SETTINGS_STALE_MS = 24 * 60 * 60_000

export function canReadIntegrationsFromSupabase(): boolean {
  return isPocketNotchShell() && !hasElectronBridge() && isClerkSupabaseConfigured()
}

function requireMobileKvContext() {
  const client = getMobileSupabaseClient()
  const uid = getMobileClerkUserId()
  if (!client || !uid) return null
  return { client, uid }
}

export async function readSpotifyStatusFromSupabase(): Promise<(SpotifyStatus & MobileSyncMeta) | null> {
  const ctx = requireMobileKvContext()
  if (!ctx) return null
  const { client, uid } = ctx
  const row = await readAppKvSnapshot<SpotifyStatus>(client, uid, "spotify", "now_playing")
  if (!row?.payload) return null
  const payload = row.payload
  const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
  return {
    ...payload,
    configured: payload.configured ?? true,
    connected:
      payload.connected ?? Boolean(payload.track || payload.isPlaying),
    isPlaying: payload.isPlaying ?? false,
    track: payload.track ?? null,
    fromSupabase: true,
    syncedAt: row.syncedAt,
    stale: age > SPOTIFY_STALE_MS,
  }
}

export async function readCalendarFromSupabase(): Promise<(CalendarSnapshot & MobileSyncMeta) | null> {
  const ctx = requireMobileKvContext()
  if (!ctx) return null
  const { client, uid } = ctx
  const row = await readAppKvSnapshot<{
    calendars?: CalendarSnapshot["calendars"]
    events?: CalendarSnapshot["events"]
    error?: string | null
  }>(client, uid, "calendar", "default")
  if (!row?.payload?.events) return null
  const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
  return {
    configured: true,
    connected: true,
    calendars: row.payload.calendars ?? [],
    events: row.payload.events,
    error: row.payload.error ?? null,
    fromSupabase: true,
    syncedAt: row.syncedAt,
    stale: age > CALENDAR_STALE_MS,
  }
}

type GitHubKvBundle = {
  login?: string
  avatarUrl?: string | null
  profile?: GitHubStatus["profile"]
  notifications?: GitHubStatus["notifications"]
  pullRequests?: GitHubStatus["pullRequests"]
  contributions?: GitHubStatus["contributions"]
  todayBreakdown?: GitHubStatus["todayBreakdown"]
  insights?: GitHubStatus["insights"]
  savedAt?: number
}

export async function readGitHubStatusFromSupabase(): Promise<(GitHubStatus & MobileSyncMeta) | null> {
  const ctx = requireMobileKvContext()
  if (!ctx) return null
  const { client, uid } = ctx
  const row = await readAppKvSnapshot<GitHubKvBundle>(client, uid, "github", "status")
  if (!row?.payload?.login) return null
  const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
  const contributions = normalizeGitHubContributions(row.payload.contributions ?? null)
  return {
    configured: true,
    connected: true,
    login: row.payload.login,
    avatarUrl: row.payload.avatarUrl ?? null,
    profile: row.payload.profile ?? null,
    notifications: row.payload.notifications ?? [],
    pullRequests: row.payload.pullRequests ?? [],
    contributions,
    todayBreakdown: row.payload.todayBreakdown ?? null,
    insights: row.payload.insights,
    fromSupabase: true,
    syncedAt: row.syncedAt,
    stale: age > GITHUB_STALE_MS,
  }
}

export async function readStravaStatusFromSupabase(): Promise<(StravaStatus & MobileSyncMeta) | null> {
  const ctx = requireMobileKvContext()
  if (!ctx) return null
  const { client, uid } = ctx
  const row = await readAppKvSnapshot<StravaStatus>(client, uid, "strava", "status")
  if (!row?.payload) return null
  const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
  return {
    ...row.payload,
    configured: row.payload.configured ?? true,
    connected: row.payload.connected ?? true,
    fromSupabase: true,
    syncedAt: row.syncedAt,
    stale: age > STRAVA_STALE_MS,
  }
}

export async function readMarketsFromSupabase(): Promise<(MarketsSnapshot & MobileSyncMeta) | null> {
  const ctx = requireMobileKvContext()
  if (!ctx) return null
  const { client, uid } = ctx
  const row = await readAppKvSnapshot<MarketsSnapshot>(client, uid, "markets", "quotes")
  if (!row?.payload?.quotes) return null
  const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
  return {
    ...row.payload,
    configured: row.payload.configured ?? true,
    fromSupabase: true,
    syncedAt: row.syncedAt,
    stale: age > MARKETS_STALE_MS,
  }
}

async function readServerStatsKv(
  namespace: "server_stats_mint" | "server_stats_pi",
  hostCandidates: string[],
): Promise<(MintServerStatus | PiServerStatus) & MobileSyncMeta | null> {
  const ctx = requireMobileKvContext()
  if (!ctx) return null
  const { client, uid } = ctx
  const kinds = [...new Set(hostCandidates.map((h) => h.trim()).filter(Boolean))]
  for (const kind of kinds) {
    const row = await readAppKvSnapshot<MintServerStatus>(client, uid, namespace, kind)
    if (!row?.payload) continue
    const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
    return {
      ...row.payload,
      fromSupabase: true,
      syncedAt: row.syncedAt,
      stale: age > SERVER_STATS_STALE_MS,
    }
  }
  return null
}

export async function readMintStatusFromSupabase(
  host = "mint",
): Promise<(MintServerStatus & MobileSyncMeta) | null> {
  return readServerStatsKv("server_stats_mint", [host, "mint", "mint-home", "mint-ts"])
}

export async function readPiStatusFromSupabase(
  host = "pi",
): Promise<(PiServerStatus & MobileSyncMeta) | null> {
  return readServerStatsKv("server_stats_pi", [host, "pi", "pi-home", "pi-ts"])
}

export async function readCursorStatusFromSupabase(): Promise<(CursorStatus & MobileSyncMeta) | null> {
  const ctx = requireMobileKvContext()
  if (!ctx) return null
  const { client, uid } = ctx
  const row = await readAppKvSnapshot<CursorStatus>(client, uid, "cursor", "status")
  if (!row?.payload) return null
  const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
  return {
    ...row.payload,
    configured: row.payload.configured ?? true,
    connected: row.payload.connected ?? false,
    fromSupabase: true,
    syncedAt: row.syncedAt,
    stale: age > CURSOR_STALE_MS,
  }
}

export async function readSettingsFromSupabase(): Promise<
  (Partial<AppSettings> & MobileSyncMeta) | null
> {
  const ctx = requireMobileKvContext()
  if (!ctx) return null
  const { client, uid } = ctx
  const row = await readAppKvSnapshot<Partial<AppSettings>>(client, uid, "settings", "default")
  if (!row?.payload || typeof row.payload !== "object") return null
  const age = row.syncedAt ? Date.now() - row.syncedAt : Number.POSITIVE_INFINITY
  return {
    ...row.payload,
    fromSupabase: true,
    syncedAt: row.syncedAt,
    stale: age > SETTINGS_STALE_MS,
  }
}