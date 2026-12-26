const fs = require("fs")
const path = require("path")
const { app } = require("electron")
const db = require("./db.cjs")
const kv = require("./snapshot-kv.cjs")
const supabaseKv = require("./supabase-kv.cjs")
const clerkSession = require("./clerk-session.cjs")
const settingsPersistence = require("./settings-persistence.cjs")
const { readTokenFile } = require("./secure-token-file.cjs")

function tokenPath(name) {
  return path.join(app.getPath("userData"), `${name}-tokens.json`)
}

function readTokenMeta(serviceKey) {
  const full = tokenPath(serviceKey)
  const tokens = readTokenFile(full)
  if (!tokens || typeof tokens !== "object") {
    return { present: false, expiresAt: null, refreshPresent: false }
  }
  const expiresAt =
    typeof tokens.expires_at === "number" && Number.isFinite(tokens.expires_at)
      ? tokens.expires_at
      : null
  const refreshPresent = Boolean(tokens.refresh_token)
  return { present: true, expiresAt, refreshPresent }
}

function settingsFileMtime() {
  try {
    return fs.statSync(path.join(app.getPath("userData"), "settings.json")).mtimeMs
  } catch {
    return null
  }
}

async function settingsDbSyncedAt() {
  const row = await kv.readWithMeta("settings", "default")
  return row?.syncedAt ?? null
}

function githubEnvConfigured() {
  const t = String(process.env.GITHUB_TOKEN || "").trim()
  return t.length > 0
}

async function collectOperationalHealth() {
  const now = Date.now()
  const dbStatus = db.status()

  let settingsPull = null
  try {
    settingsPull = await settingsPersistence.pullFromDbIfNewer()
  } catch {
    settingsPull = false
  }

  const tokenServices = [
    { id: "spotify", label: "Spotify" },
    { id: "strava", label: "Strava" },
    { id: "google-calendar", label: "Google Calendar", file: "google-calendar" },
  ]

  const tokens = tokenServices.map((svc) => {
    const fileKey = svc.file ?? svc.id
    const meta = readTokenMeta(fileKey)
    const expiresInMs = meta.expiresAt != null ? meta.expiresAt - now : null
    return {
      id: svc.id,
      label: svc.label,
      present: meta.present,
      expiresAt: meta.expiresAt,
      expiresInMs,
      refreshPresent: meta.refreshPresent,
    }
  })

  return {
    collectedAt: now,
    database: {
      configured: dbStatus.configured,
      ready: Boolean(dbStatus.ready),
      lastError: dbStatus.lastError ?? null,
      lastInitAt: dbStatus.lastInitAt ?? null,
      provider: dbStatus.provider ?? "postgres",
    },
    clerk: {
      active: clerkSession.isActive(),
      userId: clerkSession.isActive() ? clerkSession.getSession().userId ?? null : null,
      supabaseConfigured: supabaseKv.isConfigured(),
      supabaseKv: supabaseKv.canUseSupabaseKv(),
    },
    settings: {
      fileMtimeMs: settingsFileMtime(),
      dbSyncedAtMs: await settingsDbSyncedAt(),
      pulledFromDbOnRead: Boolean(settingsPull),
    },
    github: {
      tokenInEnv: githubEnvConfigured(),
    },
    tokens,
    userDataPath: app.getPath("userData"),
  }
}

module.exports = { collectOperationalHealth }