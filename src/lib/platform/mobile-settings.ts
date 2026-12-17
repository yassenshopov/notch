import { Preferences } from "@capacitor/preferences"
import type { AppSettings } from "../../config/settings"
import { isMobileNotch } from "./runtime"

const SETTINGS_KEY = "notch.settings.v1"

export async function loadPersistedMobileSettings(): Promise<Partial<AppSettings>> {
  if (!isMobileNotch()) return {}
  const { value } = await Preferences.get({ key: SETTINGS_KEY })
  if (!value) return {}
  try {
    return JSON.parse(value) as Partial<AppSettings>
  } catch {
    return {}
  }
}

export async function persistMobileSettings(settings: AppSettings): Promise<void> {
  if (!isMobileNotch()) return
  await Preferences.set({ key: SETTINGS_KEY, value: JSON.stringify(settings) })
}

export async function clearPersistedMobileSettings(): Promise<void> {
  if (!isMobileNotch()) return
  await Preferences.remove({ key: SETTINGS_KEY })
}