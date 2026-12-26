import { Capacitor } from "@capacitor/core"

export type NotchRuntime = "electron" | "android" | "web"

export function notchRuntime(): NotchRuntime {
  if (typeof window !== "undefined" && window.notch) return "electron"
  const platform = Capacitor.getPlatform()
  if (platform === "android") return "android"
  return "web"
}

export function isMobileNotch(): boolean {
  return notchRuntime() === "android"
}

/** Pocket Notch shell (Android APK, mobile web route, or android build). */
export function isPocketNotchShell(): boolean {
  if (isMobileNotch()) return true
  if (typeof __NOTCH_MOBILE_BUILD__ !== "undefined" && __NOTCH_MOBILE_BUILD__) return true
  if (typeof window !== "undefined" && /^#\/mobile\//.test(window.location.hash)) return true
  return false
}

export function isElectronNotch(): boolean {
  return notchRuntime() === "electron"
}