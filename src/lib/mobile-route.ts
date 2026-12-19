import type { NotchPanel } from "./panel-routing"
import { parsePanelId } from "./desktop-route"

export function mobileHashForPanel(panel: NotchPanel, detail?: string) {
  const base = `#/mobile/${encodeURIComponent(panel)}`
  if (panel === "people" && detail?.trim()) {
    return `${base}/${encodeURIComponent(detail.trim())}`
  }
  return base
}

export function readMobileRouteFromLocation(): {
  isMobile: boolean
  panel: NotchPanel
  personId?: string
} {
  const hash = window.location.hash.replace(/^#/, "")
  const match = hash.match(/^\/mobile\/([^/?]+)(?:\/([^/?]+))?/)
  const panel = parsePanelId(match?.[1]) ?? "overview"
  const personId =
    panel === "people" && match?.[2] ? decodeURIComponent(match[2]).trim() || undefined : undefined
  return { isMobile: Boolean(match), panel, personId }
}

export function isMobileShellRoute(): boolean {
  return readMobileRouteFromLocation().isMobile
}