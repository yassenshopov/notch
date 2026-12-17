import { isElectronNotch } from "./runtime"

/** True when the Electron preload exposes `window.notch` (OAuth, Spotify, settings, etc.). */
export function hasElectronBridge(): boolean {
  return isElectronNotch() && typeof window !== "undefined" && Boolean(window.notch)
}

export function electronBridgeUnavailableMessage(integration: string): string {
  return `${integration} connect and live APIs run in Notch desktop. On Android you can still view synced data when Supabase is configured and you're signed in.`
}