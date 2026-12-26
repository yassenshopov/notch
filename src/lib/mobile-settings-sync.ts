import { Preferences } from "@capacitor/preferences"
import type { AppSettings } from "../config/settings"
import { updateSettings } from "../config/settings-store"
import { isMobileNotch, isPocketNotchShell } from "./platform/runtime"
import {
  canReadIntegrationsFromSupabase,
  readSettingsFromSupabase,
} from "./mobile-supabase-read"

const REMOTE_SYNCED_AT_KEY = "notch.settings.remoteSyncedAt"

async function readLocalRemoteSyncedAt(): Promise<number> {
  if (!isMobileNotch()) return 0
  const { value } = await Preferences.get({ key: REMOTE_SYNCED_AT_KEY })
  if (!value) return 0
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

async function writeLocalRemoteSyncedAt(ms: number) {
  if (!isMobileNotch()) return
  await Preferences.set({ key: REMOTE_SYNCED_AT_KEY, value: String(ms) })
}

/** Pull desktop-synced settings from Supabase when newer than the local copy. */
export async function syncPocketSettingsFromSupabase(): Promise<boolean> {
  if (!isPocketNotchShell() || !canReadIntegrationsFromSupabase()) return false

  const remote = await readSettingsFromSupabase()
  if (!remote?.syncedAt) return false

  const localAt = await readLocalRemoteSyncedAt()
  if (remote.syncedAt <= localAt) return false

  const { fromSupabase: _f, syncedAt: _s, stale: _st, ...patch } = remote
  const sanitized = patch as Partial<AppSettings>
  delete (sanitized as { launchAtLogin?: boolean }).launchAtLogin
  delete (sanitized as { yearWallpaper?: unknown }).yearWallpaper

  await updateSettings(sanitized)
  await writeLocalRemoteSyncedAt(remote.syncedAt)
  return true
}

export function pocketSettingsFingerprint(settings: AppSettings): string {
  return `${settings.markets.watchlist.length}:${settings.location.mode}:${settings.theme}`
}

export function shouldRefreshPocketSettings(prev: AppSettings, next: AppSettings) {
  return pocketSettingsFingerprint(prev) !== pocketSettingsFingerprint(next)
}

export async function afterPocketSettingsHydrated() {
  if (!canReadIntegrationsFromSupabase()) return
  await syncPocketSettingsFromSupabase().catch(() => undefined)
}