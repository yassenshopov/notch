import { Preferences } from "@capacitor/preferences"

const KEY = "notch.car.syncUrl"

/** Build-time default from Vite, or URL saved on the phone (no rebuild). */
export async function resolveCarSyncBase(): Promise<string | null> {
  const fromEnv = import.meta.env.VITE_NOTCH_CAR_SYNC_URL?.trim()
  if (fromEnv) return fromEnv
  const { value } = await Preferences.get({ key: KEY })
  const saved = value?.trim()
  return saved || null
}

export async function getSavedCarSyncUrl(): Promise<string> {
  const { value } = await Preferences.get({ key: KEY })
  return value?.trim() ?? ""
}

export async function setSavedCarSyncUrl(url: string): Promise<void> {
  const trimmed = url.trim()
  if (!trimmed) {
    await Preferences.remove({ key: KEY })
    return
  }
  await Preferences.set({ key: KEY, value: trimmed })
}