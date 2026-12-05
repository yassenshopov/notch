import type { NotchPanel } from "./panel-routing"
import { parsePanelId } from "./desktop-route"

export function mobileHashForPanel(panel: NotchPanel) {
  return `#/mobile/${encodeURIComponent(panel)}`
}

export function readMobileRouteFromLocation(): { isMobile: boolean; panel: NotchPanel } {
  const hash = window.location.hash.replace(/^#/, "")
  const match = hash.match(/^\/mobile\/([^/?]+)/)
  const panel = parsePanelId(match?.[1]) ?? "overview"
  return { isMobile: Boolean(match), panel }
}

export function isMobileShellRoute(): boolean {
  return readMobileRouteFromLocation().isMobile
}