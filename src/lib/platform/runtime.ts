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

export function isElectronNotch(): boolean {
  return notchRuntime() === "electron"
}