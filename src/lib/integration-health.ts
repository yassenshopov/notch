import type { CalendarSnapshot } from "./calendar"
import type { CursorStatus } from "./cursor"
import type { GitHubStatus } from "./github"
import type { MarketsSnapshot } from "./markets"
import type { MintServerStatus } from "./mint"
import type { PiServerStatus } from "./pi"
import type { SpotifyStatus } from "./spotify"
import type { StravaStatus } from "./strava"

export type OperationalHealthSnapshot = {
  collectedAt: number
  error?: string
  database?: {
    configured: boolean
    ready: boolean
    lastError: string | null
    lastInitAt: number | null
    provider: string
  }
  clerk?: {
    active: boolean
    userId: string | null
    supabaseConfigured: boolean
    supabaseKv: boolean
  }
  settings?: {
    fileMtimeMs: number | null
    dbSyncedAtMs: number | null
    pulledFromDbOnRead: boolean
  }
  github?: { tokenInEnv: boolean }
  tokens?: {
    id: string
    label: string
    present: boolean
    expiresAt: number | null
    expiresInMs: number | null
    refreshPresent: boolean
  }[]
  userDataPath?: string
}

export type HealthSeverity = "ok" | "warn" | "error" | "idle"

export type IntegrationHealthItem = {
  id: string
  label: string
  severity: HealthSeverity
  detail: string
  panel?: import("./panel-routing").NotchPanel
}

const DAY_MS = 24 * 60 * 60 * 1000

export function formatHealthAge(ms: number | null | undefined, now = Date.now()): string {
  if (ms == null || !Number.isFinite(ms)) return "—"
  const delta = Math.max(0, now - ms)
  if (delta < 60_000) return "just now"
  if (delta < 3600_000) return `${Math.round(delta / 60_000)}m ago`
  if (delta < DAY_MS) return `${Math.round(delta / 3600_000)}h ago`
  return `${Math.round(delta / DAY_MS)}d ago`
}

function tokenSeverity(expiresInMs: number | null, present: boolean): HealthSeverity {
  if (!present) return "idle"
  if (expiresInMs == null) return "ok"
  if (expiresInMs <= 0) return "error"
  if (expiresInMs < 3 * DAY_MS) return "warn"
  return "ok"
}

function expiresDetail(expiresInMs: number | null, present: boolean): string {
  if (!present) return "Not connected on this machine"
  if (expiresInMs == null) return "Connected"
  if (expiresInMs <= 0) return "Token expired — reconnect"
  const days = Math.ceil(expiresInMs / DAY_MS)
  if (days <= 3) return `Expires in ${days} day${days === 1 ? "" : "s"}`
  return "Token healthy"
}

export function buildIntegrationHealthReport(args: {
  operational: OperationalHealthSnapshot | null
  weatherError: string | null
  spotify: SpotifyStatus
  github: GitHubStatus
  strava: StravaStatus
  cursor: CursorStatus
  calendar: CalendarSnapshot
  markets: MarketsSnapshot
  mint: MintServerStatus
  pi: PiServerStatus
}): IntegrationHealthItem[] {
  const items: IntegrationHealthItem[] = []
  const op = args.operational

  if (op?.database) {
    const db = op.database
    if (!db.configured) {
      items.push({
        id: "database",
        label: "Postgres sync",
        severity: "idle",
        detail: "DATABASE_URL not set — local-only mode",
        panel: "settings",
      })
    } else if (!db.ready || db.lastError) {
      items.push({
        id: "database",
        label: "Postgres sync",
        severity: "error",
        detail: db.lastError ?? "Database not ready",
        panel: "settings",
      })
    } else {
      items.push({
        id: "database",
        label: "Postgres sync",
        severity: "ok",
        detail: `Connected · init ${formatHealthAge(db.lastInitAt)}`,
        panel: "settings",
      })
    }
  }

  if (op?.clerk) {
    const c = op.clerk
    if (c.supabaseConfigured && !c.active) {
      items.push({
        id: "clerk",
        label: "Account sync",
        severity: "warn",
        detail: "Sign in to sync settings & snapshots",
        panel: "settings",
      })
    } else if (c.supabaseKv) {
      items.push({
        id: "clerk",
        label: "Account sync",
        severity: "ok",
        detail: "Supabase KV active",
        panel: "settings",
      })
    } else if (c.supabaseConfigured) {
      items.push({
        id: "clerk",
        label: "Account sync",
        severity: "idle",
        detail: "Supabase configured · not signed in",
        panel: "settings",
      })
    }
  }

  if (op?.settings?.dbSyncedAtMs) {
    items.push({
      id: "settings-sync",
      label: "Settings cloud copy",
      severity: "ok",
      detail: `Updated ${formatHealthAge(op.settings.dbSyncedAtMs)}`,
      panel: "settings",
    })
  }

  for (const token of op?.tokens ?? []) {
    const panel =
      token.id === "spotify"
        ? "spotify"
        : token.id === "strava"
          ? "strava"
          : token.id === "google-calendar"
            ? "calendar"
            : "settings"
    items.push({
      id: `token-${token.id}`,
      label: token.label,
      severity: tokenSeverity(token.expiresInMs, token.present),
      detail: expiresDetail(token.expiresInMs, token.present),
      panel,
    })
  }

  if (args.weatherError) {
    items.push({
      id: "weather",
      label: "Weather",
      severity: "warn",
      detail: args.weatherError,
      panel: "weather",
    })
  }

  if (args.spotify.configured || args.spotify.connected) {
    items.push({
      id: "spotify-live",
      label: "Spotify",
      severity: args.spotify.error ? "error" : args.spotify.connected ? "ok" : "warn",
      detail: args.spotify.error ?? (args.spotify.connected ? "Connected" : "Reconnect in Settings"),
      panel: "spotify",
    })
  }

  const ghToken = op?.github?.tokenInEnv ?? true
  if (!ghToken && args.github.configured) {
    items.push({
      id: "github-env",
      label: "GitHub token",
      severity: "error",
      detail: "GITHUB_TOKEN missing from .env",
      panel: "github",
    })
  } else if (args.github.error || (args.github.configured && !args.github.connected)) {
    items.push({
      id: "github",
      label: "GitHub",
      severity: "error",
      detail: args.github.error ?? args.github.message ?? "Not connected",
      panel: "github",
    })
  } else if (args.github.connected) {
    const unread = args.github.notifications?.filter((n) => n.unread).length ?? 0
    items.push({
      id: "github",
      label: "GitHub",
      severity: unread > 0 ? "warn" : "ok",
      detail: unread > 0 ? `${unread} unread notification${unread === 1 ? "" : "s"}` : "Connected",
      panel: "github",
    })
  }

  if (args.strava.error || (args.strava.configured && !args.strava.connected)) {
    items.push({
      id: "strava",
      label: "Strava",
      severity: "error",
      detail: args.strava.error ?? args.strava.message ?? "Not connected",
      panel: "strava",
    })
  }

  if (args.calendar.error && args.calendar.connected === false) {
    items.push({
      id: "calendar",
      label: "Calendar",
      severity: args.calendar.error === "sync_pending" ? "warn" : "error",
      detail: args.calendar.error,
      panel: "calendar",
    })
  }

  if (args.cursor.error) {
    items.push({
      id: "cursor",
      label: "Cursor",
      severity: "warn",
      detail: args.cursor.error,
      panel: "cursor",
    })
  }

  if (args.markets.error) {
    items.push({
      id: "markets",
      label: "Markets",
      severity: "warn",
      detail: formatMarketsShort(args.markets.error),
      panel: "markets",
    })
  }

  for (const [id, status, panel] of [
    ["mint", args.mint, "mint"],
    ["pi", args.pi, "pi"],
  ] as const) {
    if (!status.configured) continue
    if (!status.connected) {
      items.push({
        id,
        label: id === "mint" ? "Mint server" : "Raspberry Pi",
        severity: "error",
        detail: status.error ?? "SSH unreachable",
        panel,
      })
    } else if (status.memUsedPct != null && status.memUsedPct >= 90) {
      items.push({
        id: `${id}-mem`,
        label: id === "mint" ? "Mint memory" : "Pi memory",
        severity: "warn",
        detail: `RAM ${Math.round(status.memUsedPct)}%`,
        panel,
      })
    }
  }

  return items
}

function formatMarketsShort(error: string): string {
  if (error.length <= 80) return error
  return `${error.slice(0, 77)}…`
}

export function worstHealthSeverity(items: IntegrationHealthItem[]): HealthSeverity {
  if (items.some((i) => i.severity === "error")) return "error"
  if (items.some((i) => i.severity === "warn")) return "warn"
  if (items.length === 0) return "idle"
  return "ok"
}

export async function fetchOperationalHealth(): Promise<OperationalHealthSnapshot | null> {
  try {
    const raw = await window.notch?.operational?.health?.()
    return raw && typeof raw === "object" ? (raw as OperationalHealthSnapshot) : null
  } catch {
    return null
  }
}